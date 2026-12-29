import AVFoundation
import VideoToolbox

/// Real slow motion from 30 fps footage: Apple's frame-rate converter draws the frames in between.
/// `Cutroom --slow in.mov out.mov from to factor` writes a silent HEVC file that plays `factor` times longer.
enum SlowMo {
    static func render(_ input: URL, to out: URL, from: Double, until: Double, factor: Int) async throws {
        let asset = AVURLAsset(url: input)
        guard let track = try await asset.loadTracks(withMediaType: .video).first else { throw Failure("no video") }
        let (size, turn, formats) = try await track.load(.naturalSize, .preferredTransform, .formatDescriptions)
        let w = Int(size.width), h = Int(size.height)
        guard VTFrameRateConversionConfiguration.isSupported,
              let config = VTFrameRateConversionConfiguration(frameWidth: w, frameHeight: h, usePrecomputedFlow: false,
                                                             qualityPrioritization: .quality, revision: .revision1)
        else { throw Failure("this Mac cannot make in-between frames") }

        let reader = try AVAssetReader(asset: asset)
        reader.timeRange = CMTimeRange(start: CMTime(seconds: from, preferredTimescale: 600), end: CMTime(seconds: until, preferredTimescale: 600))
        let source = AVAssetReaderTrackOutput(track: track, outputSettings: config.sourcePixelBufferAttributes)
        source.alwaysCopiesSampleData = false
        reader.add(source)
        guard reader.startReading() else { throw reader.error ?? Failure("cannot read") }

        var pool: CVPixelBufferPool?
        CVPixelBufferPoolCreate(nil, nil, config.destinationPixelBufferAttributes as CFDictionary, &pool)
        guard let pool else { throw Failure("no buffers") }

        // Keep the footage's own colour (iPhone clips are HLG), so it matches the shots around it.
        var color: [String: Any]?
        if let f = formats.first, let p = f.extensions[.colorPrimaries]?.propertyListRepresentation, let t = f.extensions[.transferFunction]?.propertyListRepresentation,
           let m = f.extensions[.yCbCrMatrix]?.propertyListRepresentation {
            color = [AVVideoColorPrimariesKey: p, AVVideoTransferFunctionKey: t, AVVideoYCbCrMatrixKey: m]
        }
        var settings: [String: Any] = [AVVideoCodecKey: AVVideoCodecType.hevc, AVVideoWidthKey: w, AVVideoHeightKey: h,
                                       AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 40_000_000,
                                                                         AVVideoProfileLevelKey: kVTProfileLevel_HEVC_Main10_AutoLevel]]
        settings[AVVideoColorPropertiesKey] = color
        let writer = try AVAssetWriter(outputURL: out, fileType: .mov)
        let sink = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        sink.transform = turn
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: sink, sourcePixelBufferAttributes: nil)
        writer.add(sink)
        guard writer.startWriting() else { throw writer.error ?? Failure("cannot write") }
        writer.startSession(atSourceTime: .zero)

        let engine = VTFrameProcessor()
        try engine.startSession(configuration: config)
        defer { engine.endSession() }
        let phases = (1..<factor).map { Float($0) / Float(factor) }
        var n: Int64 = 0
        func put(_ b: CVPixelBuffer) async throws {
            while !sink.isReadyForMoreMediaData { try await Task.sleep(for: .milliseconds(5)) }
            guard adaptor.append(b, withPresentationTime: CMTime(value: n, timescale: 30)) else { throw writer.error ?? Failure("cannot write a frame") }
            n += 1
        }
        var last: (CVPixelBuffer, CMTime)?
        while let s = source.copyNextSampleBuffer() {
            guard let b = CMSampleBufferGetImageBuffer(s) else { continue }
            let t = CMSampleBufferGetPresentationTimeStamp(s)
            if let (a, ta) = last {
                try await put(a)
                let made = try phases.map { p -> (CVPixelBuffer, VTFrameProcessorFrame) in
                    var d: CVPixelBuffer?
                    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &d)
                    guard let d, let f = VTFrameProcessorFrame(buffer: d, presentationTimeStamp: CMTime(seconds: ta.seconds + (t.seconds - ta.seconds) * Double(p), preferredTimescale: 90000))
                    else { throw Failure("no frame buffer") }
                    CVBufferPropagateAttachments(a, d)
                    return (d, f)
                }
                guard let one = VTFrameProcessorFrame(buffer: a, presentationTimeStamp: ta), let two = VTFrameProcessorFrame(buffer: b, presentationTimeStamp: t),
                      let job = VTFrameRateConversionParameters(sourceFrame: one, nextFrame: two, opticalFlow: nil, interpolationPhase: phases,
                                                                submissionMode: .sequential, destinationFrames: made.map(\.1))
                else { throw Failure("cannot set up a frame") }
                _ = try await engine.process(parameters: job)
                for m in made { try await put(m.0) }
            }
            last = (b, t)
        }
        if let (a, _) = last { try await put(a) }
        if reader.status == .failed { throw reader.error ?? Failure("reading stopped") }
        sink.markAsFinished()
        await writer.finishWriting()
        if writer.status != .completed { throw writer.error ?? Failure("writing stopped") }
        print("done", out.path, "\(n) frames")
    }

    struct Failure: LocalizedError {
        let errorDescription: String?
        init(_ s: String) { errorDescription = s }
    }
}
