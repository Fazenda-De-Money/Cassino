#!/usr/bin/env python3
"""Baixa e extrai rootfs OCI por digest imutavel para execucao descartavel via bwrap."""
import hashlib, json, os, pathlib, shutil, sys, tarfile, urllib.request


def fetch_json(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_blob(url, token, dest, expected_hex):
    if os.path.exists(dest) and hashlib.sha256(open(dest, "rb").read()).hexdigest() == expected_hex:
        return
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    tmp = dest + ".tmp"
    h = hashlib.sha256()
    with urllib.request.urlopen(req, timeout=180) as resp, open(tmp, "wb") as out:
        while True:
            chunk = resp.read(65536)
            if not chunk:
                break
            out.write(chunk)
            h.update(chunk)
    actual = h.hexdigest()
    if actual != expected_hex:
        os.unlink(tmp)
        raise RuntimeError(f"digest mismatch for {dest}: got {actual}, want {expected_hex}")
    os.replace(tmp, dest)


def ensure_writable_dir(path):
    if os.path.isdir(path) and not os.path.islink(path):
        st = os.stat(path).st_mode
        if not (st & 0o700 == 0o700):
            os.chmod(path, st | 0o700)


def extract_layer(tar_path, rootfs):
    with tarfile.open(tar_path, "r:*") as tf:
        for m in tf.getmembers():
            rel = os.path.normpath(m.name).lstrip("/")
            if rel in ("", ".") or rel.startswith(".."):
                continue
            parts = rel.split("/")
            base = parts[-1]
            parent_rel = "/".join(parts[:-1])
            parent_abs = os.path.join(rootfs, parent_rel) if parent_rel else rootfs
            target = os.path.join(rootfs, rel)

            if base == ".wh..wh..opq":
                if os.path.isdir(parent_abs):
                    for child in os.listdir(parent_abs):
                        cp = os.path.join(parent_abs, child)
                        shutil.rmtree(cp) if os.path.isdir(cp) and not os.path.islink(cp) else os.unlink(cp)
                continue
            if base.startswith(".wh."):
                gone = os.path.join(parent_abs, base[4:])
                if os.path.lexists(gone):
                    shutil.rmtree(gone) if os.path.isdir(gone) and not os.path.islink(gone) else os.unlink(gone)
                continue
            if m.isdev() or m.isfifo():
                continue

            ensure_writable_dir(parent_abs)
            if m.isdir():
                os.makedirs(target, exist_ok=True)
                os.chmod(target, (m.mode & 0o777) | 0o700)
                continue
            if os.path.lexists(target):
                shutil.rmtree(target) if os.path.isdir(target) and not os.path.islink(target) else os.unlink(target)
            os.makedirs(parent_abs, exist_ok=True)
            if m.issym():
                os.symlink(m.linkname, target)
            elif m.islnk():
                link_src = os.path.join(rootfs, os.path.normpath(m.linkname).lstrip("/"))
                if os.path.lexists(link_src):
                    os.link(link_src, target)
            elif m.isfile():
                with tf.extractfile(m) as src, open(target, "wb") as dst:
                    shutil.copyfileobj(src, dst)
                os.chmod(target, (m.mode & 0o777) | 0o600)


def main():
    if len(sys.argv) != 4:
        raise SystemExit("uso: oci-rootfs.py <repo> <amd64_digest> <cache_dir>")
    repo, digest, cache_dir = sys.argv[1:]
    meta_file = os.path.join(cache_dir, "meta.json")
    rootfs = os.path.join(cache_dir, "rootfs")
    if os.path.exists(meta_file) and os.path.isdir(rootfs):
        meta = json.load(open(meta_file, encoding="utf-8"))
        if meta.get("digest") == digest:
            print(json.dumps(meta))
            return

    blobs_dir = os.path.join(cache_dir, "blobs")
    os.makedirs(blobs_dir, exist_ok=True)
    if os.path.isdir(rootfs):
        shutil.rmtree(rootfs)
    os.makedirs(rootfs, exist_ok=True)

    tok = fetch_json(f"https://auth.docker.io/token?service=registry.docker.io&scope=repository:{repo}:pull")["token"]
    accept = "application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json"
    man = fetch_json(f"https://registry-1.docker.io/v2/{repo}/manifests/{digest}",
                     {"Authorization": f"Bearer {tok}", "Accept": accept})

    cfg_dig = man["config"]["digest"]
    cfg_path = os.path.join(blobs_dir, cfg_dig.split(":")[1] + ".json")
    download_blob(f"https://registry-1.docker.io/v2/{repo}/blobs/{cfg_dig}", tok, cfg_path, cfg_dig.split(":")[1])
    cfg = json.load(open(cfg_path, encoding="utf-8"))
    env_map = dict(item.split("=", 1) for item in cfg["config"].get("Env", []) if "=" in item)

    for layer in man["layers"]:
        ldig = layer["digest"]
        lpath = os.path.join(blobs_dir, ldig.split(":")[1] + ".tar")
        download_blob(f"https://registry-1.docker.io/v2/{repo}/blobs/{ldig}", tok, lpath, ldig.split(":")[1])
        extract_layer(lpath, rootfs)

    uid, gid = 70, 70
    passwd_p = pathlib.Path(rootfs) / "etc" / "passwd"
    if passwd_p.exists():
        for line in passwd_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            cols = line.split(":")
            if cols and cols[0] == "postgres" and len(cols) >= 4:
                uid, gid = int(cols[2]), int(cols[3])
                break

    meta = {
        "repo": repo,
        "digest": digest,
        "rootfs": os.path.abspath(rootfs),
        "postgres_uid": uid,
        "postgres_gid": gid,
        "oci_path": env_map.get("PATH", "/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"),
        "pg_version_env": env_map.get("PG_VERSION", "17"),
    }
    open(meta_file, "w", encoding="utf-8").write(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta))


if __name__ == "__main__":
    main()
