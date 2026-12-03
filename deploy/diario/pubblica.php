<?php
// Inserisce il post nel diario come fa balt_diario_salva: immagini ricompresse con GD (1600 px + miniatura 640).
$dir = '/var/lib/balthasar/diario';
$db = new PDO('sqlite:/var/lib/balthasar/landing.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout=4000;');
$testo = trim(file_get_contents(__DIR__ . '/testo.md'));
$db->prepare("INSERT INTO post (creato, testo, immagini, pubblicato, fissato) VALUES (?, ?, '[]', 0, 0)")->execute([time(), $testo]);
$id = (int)$db->lastInsertId();
$nomi = [];
foreach (['../../app/docs/copertina.png', '../../app/docs/pubblico-zapruder.png', '../../app/docs/occupanti-dietro.png'] as $f) {
    $src = imagecreatefromstring(file_get_contents(__DIR__ . '/' . $f));
    $nome = 'p' . $id . '-' . bin2hex(random_bytes(5)) . '.jpg';
    foreach ([[$nome, 1600, 82], [preg_replace('/\.jpg$/', '-t.jpg', $nome), 640, 78]] as [$file, $lato, $q]) {
        $w = imagesx($src); $hh = imagesy($src); $k = min(1, $lato / max($w, $hh));
        $dst = imagecreatetruecolor(max(1, (int)round($w * $k)), max(1, (int)round($hh * $k)));
        imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));
        imagecopyresampled($dst, $src, 0, 0, 0, 0, imagesx($dst), imagesy($dst), $w, $hh);
        imageinterlace($dst, true);
        imagejpeg($dst, "$dir/$file", $q) or exit("scrittura non riuscita\n");
        chmod("$dir/$file", 0640);
    }
    $nomi[] = $nome;
}
$db->prepare('UPDATE post SET immagini = ?, pubblicato = 1 WHERE id = ?')->execute([json_encode($nomi), $id]);
echo "post $id: " . json_encode($nomi) . "\n";
