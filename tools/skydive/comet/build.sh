#!/bin/sh
cd "$(dirname "$0")" && swiftc -O main.swift ear.swift brain.swift glass.swift guide.swift phone.swift instant.swift quick.swift local.swift here.swift scene.swift voice.swift eyes.swift mirror.swift feel.swift headsup.swift partner.swift friends.swift snap.swift held.swift nav.swift watch/Trip.swift -o comet -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist
