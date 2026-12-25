#!/bin/sh
cd "$(dirname "$0")" && swiftc -O main.swift overlay.swift extras.swift ask.swift -o skydive
