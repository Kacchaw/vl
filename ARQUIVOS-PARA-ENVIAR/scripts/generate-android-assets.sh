#!/usr/bin/env bash
set -euo pipefail

source_icon="build/icon.png"
res="android/app/src/main/res"

convert "$source_icon" -resize 48x48 "$res/mipmap-mdpi/ic_launcher.png"
convert "$source_icon" -resize 72x72 "$res/mipmap-hdpi/ic_launcher.png"
convert "$source_icon" -resize 96x96 "$res/mipmap-xhdpi/ic_launcher.png"
convert "$source_icon" -resize 144x144 "$res/mipmap-xxhdpi/ic_launcher.png"
convert "$source_icon" -resize 192x192 "$res/mipmap-xxxhdpi/ic_launcher.png"

convert "$source_icon" -resize 48x48 "$res/mipmap-mdpi/ic_launcher_round.png"
convert "$source_icon" -resize 72x72 "$res/mipmap-hdpi/ic_launcher_round.png"
convert "$source_icon" -resize 96x96 "$res/mipmap-xhdpi/ic_launcher_round.png"
convert "$source_icon" -resize 144x144 "$res/mipmap-xxhdpi/ic_launcher_round.png"
convert "$source_icon" -resize 192x192 "$res/mipmap-xxxhdpi/ic_launcher_round.png"

convert "$source_icon" -resize 108x108 "$res/mipmap-mdpi/ic_launcher_foreground.png"
convert "$source_icon" -resize 162x162 "$res/mipmap-hdpi/ic_launcher_foreground.png"
convert "$source_icon" -resize 216x216 "$res/mipmap-xhdpi/ic_launcher_foreground.png"
convert "$source_icon" -resize 324x324 "$res/mipmap-xxhdpi/ic_launcher_foreground.png"
convert "$source_icon" -resize 432x432 "$res/mipmap-xxxhdpi/ic_launcher_foreground.png"

convert -size 480x320 xc:'#0b1731' \( "$source_icon" -resize 128x128 \) -gravity center -composite "$res/drawable/splash.png"
convert -size 480x320 xc:'#0b1731' \( "$source_icon" -resize 128x128 \) -gravity center -composite "$res/drawable-port-mdpi/splash.png"
convert -size 720x480 xc:'#0b1731' \( "$source_icon" -resize 192x192 \) -gravity center -composite "$res/drawable-port-hdpi/splash.png"
convert -size 960x640 xc:'#0b1731' \( "$source_icon" -resize 256x256 \) -gravity center -composite "$res/drawable-port-xhdpi/splash.png"
convert -size 1440x960 xc:'#0b1731' \( "$source_icon" -resize 384x384 \) -gravity center -composite "$res/drawable-port-xxhdpi/splash.png"
convert -size 1920x1280 xc:'#0b1731' \( "$source_icon" -resize 512x512 \) -gravity center -composite "$res/drawable-port-xxxhdpi/splash.png"
convert -size 480x320 xc:'#0b1731' \( "$source_icon" -resize 112x112 \) -gravity center -composite "$res/drawable-land-mdpi/splash.png"
convert -size 720x480 xc:'#0b1731' \( "$source_icon" -resize 168x168 \) -gravity center -composite "$res/drawable-land-hdpi/splash.png"
convert -size 960x640 xc:'#0b1731' \( "$source_icon" -resize 224x224 \) -gravity center -composite "$res/drawable-land-xhdpi/splash.png"
convert -size 1440x960 xc:'#0b1731' \( "$source_icon" -resize 336x336 \) -gravity center -composite "$res/drawable-land-xxhdpi/splash.png"
convert -size 1920x1280 xc:'#0b1731' \( "$source_icon" -resize 448x448 \) -gravity center -composite "$res/drawable-land-xxxhdpi/splash.png"

echo "Ícones e telas de abertura atualizados."
