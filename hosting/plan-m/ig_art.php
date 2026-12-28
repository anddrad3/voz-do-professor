<?php
// Invoked by the private CLI over stdin only, with a bounded JPEG and plain text.
if (PHP_SAPI !== 'cli') exit(1);
$data = json_decode(fgets(STDIN, 16000), true, 8, JSON_THROW_ON_ERROR);
$bytes = stream_get_contents(STDIN, 4000001);
$info = @getimagesizefromstring($bytes);
if (!$info || strlen($bytes)>4000000 || $info[2]!==IMAGETYPE_JPEG || $info[0]*$info[1]>16000000) exit(2);
$photo = @imagecreatefromstring($bytes);
if (!$photo) exit(3);
$font='/usr/share/fonts/dejavu-sans-fonts/DejaVuSans.ttf';
$bold='/usr/share/fonts/dejavu-sans-fonts/DejaVuSans-Bold.ttf';
if (!is_file($font) || !is_file($bold)) exit(4);
$canvas=imagecreatetruecolor(1080,1350);
$scale=min($info[0]/1080,$info[1]/1350);
$w=round(1080*$scale);
$h=round(1350*$scale);
imagecopyresampled($canvas,$photo,0,0,(int)(($info[0]-$w)/2),(int)(($info[1]-$h)/2),1080,1350,$w,$h);
unset($photo);
for ($y=0;$y<1350;$y++) {
    $opacity=.25+.05*min(1,$y/608)+.68*max(0,($y-608)/742);
    $shade=imagecolorallocatealpha($canvas,7,20,23,(int)round(127*(1-$opacity)));
    imageline($canvas,0,$y,1079,$y,$shade);
}
function measure($font,$size,$text) {
    $box=imagettfbbox($size*.75,0,$font,$text);
    if (!$box) exit(5);
    return $box[2]-$box[0];
}
function layout($font,$text,$sizes,$limit) {
    foreach ($sizes as $size) {
        $lines=[];
        $line='';
        foreach (preg_split('/\s+/u',trim($text)) as $word) {
            if (measure($font,$size,$word)>885) continue 2;
            if ($line!=='' && measure($font,$size,$line.' '.$word)>885) {
                $lines[]=$line;
                $line='';
            }
            $line=trim($line.' '.$word);
        }
        $lines[]=$line;
        $step=ceil($size*1.22);
        if ($step*count($lines)<=$limit) return [$lines,$step,$size];
    }
    exit(6);
}
function lineAt($font,$size,$x,$y,$text,$color=0xffffff) {
    global $canvas;
    if (!imagettftext($canvas,$size*.75,0,$x,$y,$color,$font,$text)) exit(7);
}
function paragraph($layout,$font,$bottom) {
    [$lines,$step,$size]=$layout;
    foreach (array_reverse($lines) as $line) {
        lineAt($font,$size,96,$bottom,$line);
        $bottom-=$step;
    }
    return $bottom;
}
imagefilledellipse($canvas,125,102,66,66,0xb62232);
foreach ([-1,1] as $side) {
    $x=125+$side*19;
    imagesetthickness($canvas,3);
    imageline($canvas,$x,90,125,95,0xffffff);
    imageline($canvas,$x,112,125,117,0xffffff);
    imageline($canvas,$x,90,$x,112,0xffffff);
}
imageline($canvas,125,95,125,117,0xffffff);
lineAt($bold,30,178,99,'Voz do Professor');
lineAt($font,22,178,135,'@voz.professor · '.$data['type']);
$bottom=paragraph(layout($font,$data['subtitle'],[29,27,25,23],160),$font,1170);
paragraph(layout($bold,$data['title'],[64,58,52,46,40,36,32],340),$bold,$bottom-36);
foreach ([[$data['source'],22,1235],[$data['credit'],18,1270],['Fonte e créditos completos na legenda · '.$data['date'],18,1300]] as [$text,$size,$y]) {
    if (measure($font,$size,$text)>888) $text='Consulte a fonte e os créditos completos na legenda.';
    lineAt($font,$size,96,$y,$text,0xe8eeee);
}
imagejpeg($canvas,null,88);
