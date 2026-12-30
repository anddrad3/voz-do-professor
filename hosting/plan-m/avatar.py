"""Constrain the input and re-encode the cropped JPEG using the provider's GD extension."""
import base64
from pathlib import Path
import subprocess
from classroom import guard

GD=r'''
$src = stream_get_contents(STDIN,330001);
$info = @getimagesizefromstring($src);
if (!$info || $info[2] !== IMAGETYPE_JPEG || $info[0]*$info[1]>1000000) exit(1);
$image = @imagecreatefromstring($src);
if (!$image) exit(1);
$ratio=min(1,512/max($info[0],$info[1]));
$thumb=imagescale($image,max(1,(int)round($info[0]*$ratio)),max(1,(int)round($info[1]*$ratio)));
if (!$thumb || !imagejpeg($thumb,null,90)) exit(1);
'''


def clean(value):
    prefix='data:image/jpeg;base64,'
    guard(isinstance(value,str) and value.startswith(prefix) and len(value)<=440000)
    data=base64.b64decode(value[len(prefix):],validate=True)
    guard(data.startswith(b'\xff\xd8') and data.endswith(b'\xff\xd9') and len(data)<330000)
    exe='/usr/local/bin/php'
    guard(Path(exe).is_file(),503)
    result=subprocess.run([exe,'-d','memory_limit=48M','-d','display_errors=0','-r',GD],
                          input=data,timeout=6,env={'PATH':'/usr/bin:/bin'},stderr=subprocess.DEVNULL,
                          stdout=subprocess.PIPE,check=False)
    guard(result.returncode==0 and result.stdout.startswith(b'\xff\xd8') and result.stdout.endswith(b'\xff\xd9'))
    output=prefix+base64.b64encode(result.stdout).decode()
    guard(len(output)<=440000)
    return output
