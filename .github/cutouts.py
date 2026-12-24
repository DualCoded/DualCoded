"""Cuts the background out of the main photo of every piece for sale that has no cutout yet.

Run by .github/workflows/cutouts.yml. Reads the public inventory, writes cutouts/<id>.webp and cutouts.js.
  python .github/cutouts.py --check   only says whether there is anything to do (no extra packages needed)
  python .github/cutouts.py           makes the missing cutouts
A result that looks torn is not used: the site keeps the normal photo, and that photo isn't tried again.
"""
import io, json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, "cutouts.js")
W, H = 800, 1000
MAX_PER_RUN = 15


def get(url, headers=None):
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers or {"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
        return r.read(30_000_000)


def inventory():
    cfg = open(os.path.join(ROOT, "config.js"), encoding="utf-8").read()
    url = re.search(r'SUPABASE_URL: "([^"]+)"', cfg)[1]
    key = re.search(r'SUPABASE_ANON_KEY: "([^"]+)"', cfg)[1]   # the public, read-only key the site itself uses
    return json.loads(get(url + "/rest/v1/items?select=id,title,photos&status=in.(available,hold)&order=created_at.desc",
                          {"apikey": key, "Authorization": "Bearer " + key}))


def photo_key(url):
    """The part of a photo's address that changes when the photo changes, whatever size is asked for."""
    m = re.search(r"//media-photos\.depop\.com/.+/([^/]+)/P\d+\.jpg", url)
    return m[1] if m else url


def load():
    head, body = open(JS, encoding="utf-8").read().split("window.DC_CUTOUTS = ")
    return head, json.loads(body.rstrip().rstrip(";"))


def missing(items, cuts):
    out = []
    for i in items:
        k = str(i["id"])[:8]
        if not re.fullmatch(r"[0-9a-f]{8}", k) or not i.get("photos") or not i["photos"][0]:
            continue
        key = photo_key(i["photos"][0])
        if cuts.get(k) not in (key, "-" + key):   # "-": tried, the result wasn't good enough
            out.append((k, key, i))
    return out[:MAX_PER_RUN]


def problem(alpha):
    """Why a cutout can't be used, or an empty string if it looks right."""
    import numpy as np
    from scipy import ndimage as nd
    a = np.asarray(alpha.resize((320, 320)))
    m = a > 128
    cover = m.mean()
    if not .06 < cover < .9:
        return f"covers {cover:.0%} of the photo"
    solid = nd.binary_fill_holes(nd.binary_closing(np.pad(m, 20), iterations=12))
    if m.sum() / solid.sum() < .88:
        return f"torn: only {m.sum() / solid.sum():.0%} solid"
    soft = ((a > 40) & (a < 215)).sum() / m.sum()
    if soft > .12:
        return f"{soft:.0%} see-through"
    ys, xs = np.where(m)
    if (ys.max() - ys.min()) < 90 or (xs.max() - xs.min()) < 90:
        return "too small: probably only part of the piece"
    return ""


def frame(cut):
    """Centers the piece on the 4:5 canvas the shop's cards use."""
    from PIL import Image
    x0, y0, x1, y1 = cut.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    y0 += 4 * (y0 <= 3)
    y1 -= 12 * (y1 >= cut.height - 3)   # a hem cut off by the photo leaves a pale strip
    cut = cut.crop((x0, y0, x1, y1))
    s = min(W * .92 / cut.width, H * .86 / cut.height)
    cut = cut.resize((round(cut.width * s), round(cut.height * s)), Image.LANCZOS)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.paste(cut, ((W - cut.width) // 2, (H - cut.height) // 2))
    return out


def main():
    head, cuts = load()
    todo = missing(inventory(), cuts)
    print(f"{len(todo)} to cut out:", ", ".join(ascii(i["title"]) for _, _, i in todo) or "nothing new")
    if "--check" in sys.argv:
        if os.environ.get("GITHUB_OUTPUT"):
            open(os.environ["GITHUB_OUTPUT"], "a").write(f"todo={len(todo)}\n")
        return
    if not todo:
        return
    from PIL import Image, ImageOps
    from rembg import new_session, remove
    session = new_session("birefnet-general-lite", providers=["CPUExecutionProvider"])
    for k, key, i in todo:
        try:
            photo = ImageOps.exif_transpose(Image.open(io.BytesIO(get(i["photos"][0])))).convert("RGB")
        except Exception as e:   # the photo couldn't be fetched: try again next time
            print(k, "skipped for now:", type(e).__name__)
            continue
        photo.thumbnail((1600, 1600))
        cut = remove(photo, session=session)
        bad = problem(cut.getchannel("A"))
        if bad:
            print(k, "not used,", bad)
        else:
            os.makedirs(os.path.join(ROOT, "cutouts"), exist_ok=True)
            frame(cut).save(os.path.join(ROOT, "cutouts", k + ".webp"), quality=84, method=6)
            print(k, "done")
        cuts[k] = ("-" if bad else "") + key
    with open(JS, "w", encoding="utf-8", newline="\n") as f:
        f.write(head + "window.DC_CUTOUTS = " + json.dumps(cuts, indent=2) + ";\n")


if __name__ == "__main__":
    main()
