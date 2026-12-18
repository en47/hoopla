"""Cut vintage portraits into collage puppet pieces.
usage: python heads.py <spec.json> <outdir> [only_id]
spec: list of {id, face (index), tone: bw|sepia|tint|color, flip}
"""
import json, sys, os, math, random
import numpy as np, cv2
from PIL import Image, ImageFilter, ImageEnhance, ImageOps
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

M = os.path.join(os.path.dirname(__file__), '..', 'models')
fl = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=os.path.join(M, 'face_landmarker.task')), num_faces=6,
    min_face_detection_confidence=0.3, min_face_presence_confidence=0.3))
seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
    base_options=BaseOptions(model_asset_path=os.path.join(M, 'selfie_multiclass.tflite')), output_category_mask=True))

LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
RIGHT_EYE = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398]
LBROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46]
RBROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]
LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]


def rough_poly(mask, eps_frac, jitter, rng):
    """mask -> scissor-cut polygon mask (straight segments, slight jitter)"""
    cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not cnts:
        return mask
    c = max(cnts, key=cv2.contourArea)
    peri = cv2.arcLength(c, True)
    ap = cv2.approxPolyDP(c, eps_frac * peri, True).reshape(-1, 2).astype(np.float32)
    ap += rng.uniform(-jitter, jitter, ap.shape)
    out = np.zeros_like(mask)
    cv2.fillPoly(out, [ap.astype(np.int32)], 255)
    return out


def tone(rgb, kind, rng):
    im = Image.fromarray(rgb)
    if kind == 'color':
        im = ImageEnhance.Color(im).enhance(0.55)
        im = ImageEnhance.Contrast(im).enhance(1.18)
        a = np.asarray(im).astype(np.float32)
        # faded magazine print: lift blacks, warm highlights
        a = a * np.array([0.98, 0.93, 0.82]) + np.array([18, 14, 10])
    else:
        g = ImageOps.autocontrast(im.convert('L'), cutoff=1.2)
        g = ImageEnhance.Contrast(g).enhance(1.25)
        a = np.asarray(g).astype(np.float32)[..., None] / 255.0
        if kind == 'bw':
            ink, paper = np.array([28, 26, 30]), np.array([238, 232, 216])
        elif kind == 'sepia':
            ink, paper = np.array([52, 32, 22]), np.array([240, 222, 190])
        elif kind == 'blue':
            ink, paper = np.array([22, 34, 78]), np.array([236, 230, 214])
        else:  # 'red' tint
            ink, paper = np.array([92, 22, 26]), np.array([246, 222, 200])
        a = ink + (paper - ink) * a
    # print grain
    n = rng.normal(0, 9, a.shape[:2])[..., None]
    a = np.clip(a + n, 0, 255).astype(np.uint8)
    return a


def process(spec, outdir, rng):
    sid = spec['id']
    img = cv2.imread(f"src/{sid}.jpg", cv2.IMREAD_COLOR)
    if img is None:
        img = np.asarray(Image.open(f"src/{sid}.jpg").convert('RGB'))[:, :, ::-1].copy()
    if spec.get('flip'):
        img = cv2.flip(img, 1)
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    H, W = rgb.shape[:2]
    mpimg = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
    res = fl.detect(mpimg)
    if not res.face_landmarks:
        print('NO FACE', sid); return None
    faces = sorted(res.face_landmarks, key=lambda f: np.mean([p.x for p in f]))
    lm = faces[min(spec.get('face', 0), len(faces) - 1)]
    P = np.array([[p.x * W, p.y * H] for p in lm])
    sm = seg.segment(mpimg).category_mask.numpy_view()
    person = (sm != 0).astype(np.uint8) * 255

    oval = P[OVAL]
    fx0, fy0 = oval.min(0); fx1, fy1 = oval.max(0)
    fw, fh = fx1 - fx0, fy1 - fy0
    cx = (fx0 + fx1) / 2
    # crop: generous above for hair/hat, below to include neck + collar
    up = spec.get('up', 0.95); down = spec.get('down', 0.42); side = spec.get('side', 0.62)
    x0 = int(max(0, cx - fw * (0.5 + side))); x1 = int(min(W, cx + fw * (0.5 + side)))
    y0 = int(max(0, fy0 - fh * up)); y1 = int(min(H, fy1 + fh * down))
    crop = rgb[y0:y1, x0:x1].copy()
    pm = person[y0:y1, x0:x1].copy()
    Pc = P - [x0, y0]
    ch, cw = crop.shape[:2]

    # face oval always included (segmenter misses on old prints)
    om = np.zeros((ch, cw), np.uint8)
    cv2.fillPoly(om, [cv2.convexHull(Pc[OVAL].astype(np.int32))], 255)
    pm = cv2.bitwise_or(pm, om)
    # neck stub: trapezoid under chin, then cut everything below a wobbly bottom line
    chin = Pc[152]
    bottom = int(min(ch - 1, chin[1] + fh * down * 0.95))
    pm[bottom:, :] = 0
    # envelope: head ellipse + shoulder trapezoid — stops segmenter leaks into the backdrop
    env = np.zeros((ch, cw), np.uint8)
    ccx = cx - x0; ccy = fy0 - y0 + fh * 0.38
    cv2.ellipse(env, (int(ccx), int(ccy)), (int(fw * spec.get('envx', 0.92)), int(fh * 1.02)), 0, 0, 360, 255, -1)
    cy0 = int(Pc[152][1] - fh * 0.1)
    trap = np.array([[ccx - fw * 0.55, cy0], [ccx + fw * 0.55, cy0], [ccx + fw * 1.15, ch], [ccx - fw * 1.15, ch]], np.int32)
    cv2.fillPoly(env, [trap], 255)
    pm = cv2.bitwise_and(pm, env)
    # keep only component touching face
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(fw * 0.04) | 1, int(fw * 0.04) | 1))
    pm = cv2.morphologyEx(pm, cv2.MORPH_CLOSE, k, iterations=2)
    n, lab = cv2.connectedComponents(pm)
    fl_ = lab[int(Pc[1][1]), int(Pc[1][0])]
    if fl_ > 0:
        pm = np.where(lab == fl_, 255, 0).astype(np.uint8)
    # loose scissor cut around the person (keeps a little background like a real hand cut)
    dil = int(fw * spec.get('loose', 0.05)) | 1
    cut = cv2.dilate(pm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dil, dil)))
    cut = rough_poly(cut, 0.006, fw * 0.008, rng)
    border = int(fw * 0.05) | 1
    paper = cv2.dilate(cut, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (border, border)))
    paper = rough_poly(paper, 0.004, fw * 0.01, rng)

    # pad canvas so border fits
    pad = border + 4
    def padimg(a, val=0):
        return cv2.copyMakeBorder(a, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=val)
    crop_t = tone(crop, spec.get('tone', 'bw'), rng)
    crop_t = padimg(crop_t, (235, 230, 215)); cut = padimg(cut); paper = padimg(paper)
    Pc = Pc + pad
    ch, cw = cut.shape

    # eye pieces + inpaint them out of base
    def piece_from_pts(idx, margin_x, margin_y):
        pts = Pc[idx]
        ex0, ey0 = pts.min(0); ex1, ey1 = pts.max(0)
        ew = ex1 - ex0
        c = pts.mean(0)
        rx = ew * (0.5 + margin_x); ry = max(ey1 - ey0, ew * 0.32) * (0.5 + margin_y)
        poly = []
        for i in range(9):
            a = i / 9 * 2 * math.pi + rng.uniform(-0.12, 0.12)
            r = 1 + rng.uniform(-0.06, 0.06)
            poly.append([c[0] + math.cos(a) * rx * r, c[1] + math.sin(a) * ry * r])
        m = np.zeros((ch, cw), np.uint8)
        cv2.fillPoly(m, [np.array(poly, np.int32)], 255)
        return m, c, rx, ry

    eyeLm, eyeLc, _, _ = piece_from_pts(LEFT_EYE, 0.32, 0.9)
    eyeRm, eyeRc, _, _ = piece_from_pts(RIGHT_EYE, 0.32, 0.9)
    mouthm, mouthc, mrx, mry = piece_from_pts(LIPS, 0.22, 0.55)

    base_bgr = cv2.cvtColor(crop_t, cv2.COLOR_RGB2BGR)
    inm = cv2.dilate(cv2.bitwise_or(eyeLm, eyeRm), np.ones((5, 5), np.uint8))
    base_in = cv2.inpaint(base_bgr, inm, int(fw * 0.05), cv2.INPAINT_TELEA)
    # closed-lid line drawn on inpainted base
    for idx in (LEFT_EYE, RIGHT_EYE):
        pts = Pc[idx]
        a, b = pts[np.argmin(pts[:, 0])], pts[np.argmax(pts[:, 0])]
        mid = (a + b) / 2 + [0, (b[0] - a[0]) * 0.12]
        curve = np.array([a, (a + mid) / 2 + [0, 2], mid, (b + mid) / 2 + [0, 2], b], np.int32)
        cv2.polylines(base_in, [curve], False, (40, 32, 30), max(2, int(fw * 0.012)), cv2.LINE_AA)
    base_in = cv2.cvtColor(base_in, cv2.COLOR_BGR2RGB)

    # compose RGBA: paper border white + photo inside cut
    def rgba(photo, alpha_cut, alpha_paper, paper_col=(246, 241, 228)):
        out = np.zeros((ch, cw, 4), np.uint8)
        pc = np.array(paper_col, np.float32)
        noise = rng.normal(0, 4, (ch, cw, 1))
        out[..., :3] = np.clip(pc + noise, 0, 255)
        inside = alpha_cut > 0
        out[inside, :3] = photo[inside]
        out[..., 3] = alpha_paper
        return out

    full = rgba(crop_t, cut, paper)
    # jaw split line: through mouth centre line extended across, slight tilt along eye axis
    eyevec = eyeRc - eyeLc
    ang = math.atan2(eyevec[1], eyevec[0])
    ml, mr = Pc[61], Pc[291]
    mcy = (Pc[13][1] + Pc[14][1]) / 2
    mid = np.array([(ml[0] + mr[0]) / 2, mcy])
    dirv = np.array([math.cos(ang), math.sin(ang)])
    normal = np.array([-dirv[1], dirv[0]])
    L = cw * 2
    # polyline: flat across mouth, then drops slightly toward jaw corners (like a ventriloquist cut)
    mw = np.linalg.norm(mr - ml)
    pA = mid - dirv * mw * 0.62
    pB = mid + dirv * mw * 0.62
    pA2 = pA - dirv * fw * 0.6 + normal * fh * 0.025
    pB2 = pB + dirv * fw * 0.6 + normal * fh * 0.025
    far = [pB2 + dirv * L, pB2 + dirv * L + normal * L, pA2 - dirv * L + normal * L, pA2 - dirv * L]
    jawpoly = np.array([pA2, pA, pB, pB2] + far, np.int32)
    jm = np.zeros((ch, cw), np.uint8)
    cv2.fillPoly(jm, [jawpoly], 255)
    # restrict jaw to lower face: face oval pushed a little outward + down past chin
    ov = Pc[OVAL].copy(); cen = ov.mean(0)
    ov = cen + (ov - cen) * [1.06, 1.04] + [0, fh * 0.03]
    fm = np.zeros((ch, cw), np.uint8)
    cv2.fillPoly(fm, [cv2.convexHull(ov.astype(np.int32))], 255)
    jm = cv2.bitwise_and(jm, fm)
    jm = cv2.bitwise_and(jm, cut)
    jm = rough_poly(jm, 0.008, fw * 0.004, rng)
    jaw = full.copy(); jaw[..., 3] = jm
    top = full
    # mouth hole: jaw silhouette, dark throat with teeth row along the cut
    hole = np.zeros((ch, cw, 4), np.uint8)
    yy, xx = np.mgrid[0:ch, 0:cw]
    dd = np.sqrt(((xx - mid[0]) / (fw * 0.5)) ** 2 + ((yy - mid[1]) / (fh * 0.35)) ** 2)
    t = np.clip(dd, 0, 1)[..., None]
    hole[..., :3] = (np.array([22, 4, 8]) * (1 - t) + np.array([112, 18, 26]) * t).astype(np.uint8)
    if spec.get('teeth', True):
        mwid = np.linalg.norm(mr - ml)
        nT = 7
        for i in range(nT):
            u0 = -0.55 + i * 1.1 / nT; u1 = u0 + 1.1 / nT * 0.9
            a0 = mid + dirv * mwid * u0; a1 = mid + dirv * mwid * u1
            th = mwid * rng.uniform(0.09, 0.14)
            poly = np.array([a0, a1, a1 + normal * th, a0 + normal * th * 0.9], np.int32)
            cv2.fillPoly(hole, [poly], (236, 228, 205, 0))
    hole[..., 3] = jm
    def bordered_piece(mask, src_rgb, bw):
        pm2 = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (bw, bw)))
        pm2 = rough_poly(pm2, 0.01, 1.2, rng)
        return rgba(src_rgb, mask, pm2)

    bwid = max(3, int(fw * 0.012)) | 1
    eyeL = bordered_piece(eyeLm, crop_t, bwid)
    eyeR = bordered_piece(eyeRm, crop_t, bwid)
    mouth = bordered_piece(mouthm, crop_t, bwid)
    def lid(mask):
        o = np.dstack([base_in, cv2.GaussianBlur(cv2.dilate(mask, np.ones((3, 3), np.uint8)), (5, 5), 0)])
        return o
    lidL, lidR = lid(eyeLm), lid(eyeRm)

    # crop all to bbox of paper, and export pieces with boxes in normalised coords
    ys, xs = np.where(paper > 0)
    bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    BW, BH = bx1 - bx0, by1 - by0
    scale = spec.get('px', 520) / BW
    os.makedirs(outdir, exist_ok=True)
    meta = dict(id=spec['name'], w=round(BW * scale), h=round(BH * scale), src=sid)

    def save(name, arr):
        a = arr[by0:by1, bx0:bx1] if name in ('top', 'jaw', 'hole') else arr
        if name not in ('top', 'jaw', 'hole'):
            yy, xx = np.where(a[..., 3] > 0)
            px0, py0, px1, py1 = xx.min(), yy.min(), xx.max() + 1, yy.max() + 1
            a = a[py0:py1, px0:px1]
            box = [(px0 - bx0) / BW, (py0 - by0) / BH, (px1 - px0) / BW, (py1 - py0) / BH]
        else:
            box = [0, 0, 1, 1]
        im = Image.fromarray(a, 'RGBA')
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
        im.save(f"{outdir}/{spec['name']}_{name}.webp", 'WEBP', quality=82, method=6)
        meta[name] = [round(v, 4) for v in box]

    for nm, arr in (('top', top), ('jaw', jaw), ('hole', hole), ('eyeL', eyeL), ('eyeR', eyeR), ('mouth', mouth), ('lidL', lidL), ('lidR', lidR)):
        save(nm, arr)
    # anchor points (normalised)
    def nrm(p): return [round((p[0] - bx0) / BW, 4), round((p[1] - by0) / BH, 4)]
    meta['mouthC'] = nrm(mid); meta['mouthW'] = round(mw / BW, 4)
    meta['jawPivot'] = nrm(mid)
    meta['chin'] = nrm(Pc[152]); meta['forehead'] = nrm(Pc[10])
    meta['faceW'] = round(fw / BW, 4); meta['angle'] = round(math.degrees(ang), 2)
    meta['neck'] = nrm([cx - x0 + pad, by1 - 1])
    meta['jawLine'] = [nrm(pA2), nrm(pA), nrm(pB), nrm(pB2)]
    return meta


if __name__ == '__main__':
    specs = json.load(open(sys.argv[1]))
    outdir = sys.argv[2]
    only = sys.argv[3] if len(sys.argv) > 3 else None
    allm = {}
    mf = os.path.join(outdir, 'heads.json')
    if os.path.exists(mf):
        allm = {m['id']: m for m in json.load(open(mf))}
    for s in specs:
        if only and s['name'] != only:
            continue
        rng = np.random.default_rng(sum(map(ord, s['name'])) * 7919)
        m = process(s, outdir, rng)
        if m:
            allm[m['id']] = m
            print('ok', s['name'], m['w'], m['h'])
    json.dump(list(allm.values()), open(mf, 'w'), indent=1)
