#!/bin/sh
cd "$(dirname "$0")" && swiftc -O main.swift ear.swift brain.swift -o comet
