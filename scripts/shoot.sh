#!/bin/bash
# usage: shoot.sh <nav-button-text> <file-name>
name="$1"; file="$2"
openref=$(agent-browser snapshot -i -c 2>/dev/null | rg -o 'button "قائمة الشاشات" \[expanded=false, ref=(e[0-9]+)\]' -r '$1' | head -1)
if [ -n "$openref" ]; then agent-browser click "$openref" >/dev/null 2>&1; sleep 0.7; fi
ref=$(agent-browser snapshot -i -c 2>/dev/null | rg -o "button \"$name\" \[ref=(e[0-9]+)\]" -r '$1' | head -1)
if [ -z "$ref" ]; then echo "NOT FOUND: $name"; exit 1; fi
agent-browser click "$ref" >/dev/null 2>&1
sleep 1.5
# أغلق القائمة إن بقيت مفتوحة
expanded=$(agent-browser snapshot -i -c 2>/dev/null | rg -o 'button "قائمة الشاشات" \[expanded=true, ref=(e[0-9]+)\]' -r '$1' | head -1)
if [ -n "$expanded" ]; then agent-browser press Escape >/dev/null 2>&1; sleep 0.6; fi
sleep 1.2
agent-browser screenshot --full "/tmp/render/screens/$file"
h=$(agent-browser eval "document.querySelector('h1')?.textContent" 2>/dev/null)
echo "saved $file — h1: $h"
