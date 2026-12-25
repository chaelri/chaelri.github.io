#!/bin/sh
cd "$(dirname "$0")" && swiftc -O main.swift overlay.swift -o skydive
