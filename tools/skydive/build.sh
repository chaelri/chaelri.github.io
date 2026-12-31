#!/bin/sh
cd "$(dirname "$0")" && swiftc -O main.swift overlay.swift extras.swift ask.swift painted.swift tour.swift items.swift bg.swift cdp.swift -o skydive
