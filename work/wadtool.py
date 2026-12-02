#!/usr/bin/env python3
"""Estrattore per gli archivi .WAD di JFK Reloaded (magic 0x01011234).
Formato (ricostruito):
  header: u32 magic, u32 0, u32 strtab_size, u32 n_files, u32 n_dirs
  strtab: nomi ASCII terminati da \0 (deduplicati)
  record da 16 byte in pre-order:
    dir : (name_off, n_files, n_subdirs, 0) -> poi le sottocartelle (ricorsive), poi i file
    file: (name_off, size, offset, 0)
Uso: wadtool.py list|extract file.wad [outdir]
"""
import struct, sys, os, hashlib

def parse(path):
    d = open(path, 'rb').read()
    magic, _, strsz, nf, nd = struct.unpack_from('<5I', d, 0)
    assert magic == 0x01011234, hex(magic)
    st = d[20:20 + strsz]
    nm = lambda o: st[o:st.index(b'\0', o)].decode('latin1')
    pos = [20 + strsz]
    out = []
    def rec():
        r = struct.unpack_from('<4I', d, pos[0]); pos[0] += 16; return r
    def walk(prefix):
        name, nfiles, nsub, _ = rec()
        p = prefix + [nm(name)]
        for _ in range(nsub): walk(p)
        for _ in range(nfiles):
            n, size, off, flag = rec()
            out.append(('/'.join(p + [nm(n)]), off, size, flag))
    walk([])
    assert len(out) == nf, (len(out), nf)
    return d, out

if __name__ == '__main__':
    cmd, path = sys.argv[1], sys.argv[2]
    d, entries = parse(path)
    if cmd == 'list':
        for p, off, size, fl in entries:
            print(f'{size:10d} {off:10d} {fl} {hashlib.md5(d[off:off+size]).hexdigest()} {p}')
    elif cmd == 'extract':
        outdir = sys.argv[3]
        for p, off, size, fl in entries:
            dst = os.path.join(outdir, *p.split('/'))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            open(dst, 'wb').write(d[off:off + size])
        print(len(entries), 'files')
