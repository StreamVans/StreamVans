#!/usr/bin/env python3
"""Verify a built Android bundle/APK does NOT declare the Google Play photo/video permissions.

Usage:  python check_aab_permissions.py path/to/app-release.aab   (or .apk)

Scans the merged manifest inside the artifact (AAB: base/manifest/AndroidManifest.xml, protobuf;
APK: AndroidManifest.xml, binary XML) for the permission names as UTF-8 and UTF-16 strings — the
encodings those formats use — so no Android SDK / bundletool is needed. Exit code 0 = compliant.
"""
import sys
import zipfile

BLOCKED = (
    "android.permission.READ_MEDIA_IMAGES",
    "android.permission.READ_MEDIA_VIDEO",
    "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
)
EXPECTED = ("android.permission.CAMERA", "android.permission.INTERNET")


def main(path: str) -> int:
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if n.endswith("AndroidManifest.xml")]
        if not names:
            print("No AndroidManifest.xml found in", path)
            return 2
        blobs = {n: z.read(n) for n in names}

    def present(perm: str) -> list:
        hits = []
        for n, b in blobs.items():
            if perm.encode("utf-8") in b or perm.encode("utf-16-le") in b:
                hits.append(n)
        return hits

    ok = True
    print(f"Artifact: {path}\nManifests: {', '.join(names)}\n")
    for perm in BLOCKED:
        hits = present(perm)
        print(f"  {'FOUND  ' if hits else 'absent '} {perm}" + (f"  <- {hits}" if hits else ""))
        ok = ok and not hits
    print()
    for perm in EXPECTED:
        print(f"  {'present' if present(perm) else 'MISSING'} {perm} (expected)")
    print("\nRESULT:", "COMPLIANT — no READ_MEDIA_* permissions declared" if ok else "NOT COMPLIANT")
    return 0 if ok else 1


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
