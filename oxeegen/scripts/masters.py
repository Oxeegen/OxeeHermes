"""Writes the master SVGs into oxeegen/assets from the Oxee mark (oxee-mark.png).

The mark is the Oxee favicon used as-is: purple sliced circle on a transparent 1024 canvas, at 94%
(Hermes-Desktop-Oxeegen-Customizations, 03-oxee-branding). Each master embeds it, so raster.cjs and
apply-desktop-assets.cjs keep rendering every platform size from SVG.
"""
import base64, os, sys

OUT = sys.argv[1]

with open(os.path.join(OUT, 'oxee-mark.png'), 'rb') as f:
    DATA = 'data:image/png;base64,' + base64.b64encode(f.read()).decode()

MARK = f'<image href="{DATA}" width="1024" height="1024"/>'


def svg(name, defs, body):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>{defs}</defs>{body}</svg>\n')


# The mark as shipped, in both appearances (icon and icon-dark are the same picture)
svg('icon.svg', '', MARK)
svg('icon-dark.svg', '', MARK)
# Dev: the mark drained of chroma, so a dev run is told apart in the dock
svg('icon-dev.svg', '<filter id="d"><feColorMatrix type="saturate" values="0.15"/></filter>',
    f'<g filter="url(#d)">{MARK}</g>')
# Mono: the mark's silhouette (alpha, not luminance: the purple would come out faint), for the
# tray, template images and the macOS 26 tinted layer
SILHOUETTE = f'<mask id="m" style="mask-type:alpha">{MARK}</mask>'
svg('icon-mono.svg', SILHOUETTE, '<rect width="1024" height="1024" fill="#fff" mask="url(#m)"/>')
svg('icon-mono-black.svg', SILHOUETTE, '<rect width="1024" height="1024" fill="#000" mask="url(#m)"/>')
