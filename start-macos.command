#!/bin/bash
# Double-click in Finder to start Find Nemo and open it in your browser.
# The first time, macOS may block it: right-click the file, choose Open, then Open again.
exec bash "$(cd "$(dirname "$0")" && pwd)/scripts/launch.sh"
