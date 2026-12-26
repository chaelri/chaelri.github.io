#!/bin/sh
cd "$(dirname "$0")" && swiftc -O main.swift ear.swift brain.swift glass.swift stage.swift -o comet
