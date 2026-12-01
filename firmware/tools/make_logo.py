# Makes src/logo_jpg.h (the boot logo, 480 x 320 baseline JPEG) from the app's logo.
# Run from the firmware folder:  python tools/make_logo.py
import io
from PIL import Image

logo = Image.open("../app/src/assets/kivo-logo.png").convert("RGB")
canvas = Image.new("RGB", (480, 320), logo.getpixel((2, 2)))
side = 300
canvas.paste(logo.resize((side, side), Image.LANCZOS), ((480 - side) // 2, (320 - side) // 2))
buf = io.BytesIO()
canvas.save(buf, "JPEG", quality=88, progressive=False, optimize=False)
data = buf.getvalue()
with open("src/logo_jpg.h", "w", newline="\n") as f:
    f.write("// Boot logo, made by tools/make_logo.py. Do not edit.\n#pragma once\n#include <Arduino.h>\n\n")
    f.write("static const uint8_t LOGO_JPG[] PROGMEM = {\n")
    for i in range(0, len(data), 20):
        f.write("  " + ",".join(str(b) for b in data[i:i + 20]) + ",\n")
    f.write("};\n")
print(len(data), "bytes")
