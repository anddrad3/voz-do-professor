"""Scoped temporary entry. No proxy, cookies, API, database or DNS changes."""
import os
from pathlib import Path
import sys
import zipfile
from credentials import require,owned_parent


def install():
    home=Path.home().resolve()
    release=Path(sys.argv[0]).resolve(strict=True)
    require(release.parent==home/'voz-professor-migracao')
    owned_parent(release.parent)
    website=home/'vozdoprofessor.com.br'
    owned_parent(website)
    rules=website/'.htaccess'
    handler=website/'cgi-bin'
    with zipfile.ZipFile(release) as package:
        content=package.read('transition.htaccess')
    require(not rules.is_symlink() and not handler.is_symlink())
    require({f.name for f in website.iterdir()}<={'.htaccess','.well-known','cgi-bin'})
    if handler.exists():
        owned_parent(handler)
        require(not any(handler.iterdir()))
    else:
        handler.mkdir(mode=0o755)
        handler.chmod(0o755)
    if rules.exists():
        require(rules.read_bytes()==content)
    else:
        with rules.open('xb') as out:
            out.write(content)
            out.flush()
            os.fsync(out.fileno())
        rules.chmod(0o644)
    require(rules.read_bytes()==content)
    print('OK temporary GET/HEAD redirect only. No public database, no credentials and no jobs.')
