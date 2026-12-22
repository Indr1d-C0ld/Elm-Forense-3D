<?php
// Versione 0.3.0: nuovo post nel diario (italiano e inglese) e immagini aggiornate nel post di presentazione (n. 39).
$dir = '/var/lib/balthasar/diario';
$db = new PDO('sqlite:/var/lib/balthasar/landing.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout=4000;');

function carica(int $id, array $files, string $dir): array {
    $nomi = [];
    foreach ($files as $f) {
        $src = imagecreatefromstring(file_get_contents(__DIR__ . "/$f.png")) or exit("immagine $f illeggibile\n");
        $nome = 'p' . $id . '-' . bin2hex(random_bytes(5)) . '.jpg';
        foreach ([[$nome, 1600, 82], [preg_replace('/\.jpg$/', '-t.jpg', $nome), 640, 78]] as [$file, $lato, $q]) {
            $w = imagesx($src); $h = imagesy($src); $k = min(1, $lato / max($w, $h));
            $dst = imagecreatetruecolor(max(1, (int)round($w * $k)), max(1, (int)round($h * $k)));
            imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));
            imagecopyresampled($dst, $src, 0, 0, 0, 0, imagesx($dst), imagesy($dst), $w, $h);
            imageinterlace($dst, true);
            imagejpeg($dst, "$dir/$file", $q) or exit("scrittura non riuscita\n");
            chmod("$dir/$file", 0640);
        }
        $nomi[] = $nome;
    }
    return $nomi;
}

$it = trim(file_get_contents(__DIR__ . '/testo-0.3.0.md'));
$c = $db->prepare('SELECT count(*) FROM post WHERE testo = ?');
$c->execute([$it]);
if ($c->fetchColumn()) exit("post già presente\n");
$db->prepare("INSERT INTO post (creato, testo, testo_en, immagini, pubblicato, fissato) VALUES (?, ?, ?, '[]', 0, 0)")
   ->execute([time(), $it, trim(file_get_contents(__DIR__ . '/testo-0.3.0.en.md'))]);
$id = (int)$db->lastInsertId();
$nuove = carica($id, ['persone-blender', 'ss100x-scena', 'veicoli-blender', 'filmato-sincronizzato'], $dir);
$db->prepare('UPDATE post SET immagini = ?, pubblicato = 1 WHERE id = ?')->execute([json_encode($nuove), $id]);
echo "post $id: " . json_encode($nuove) . "\n";

$vecchio = carica(39, ['copertina', 'pubblico-zapruder', 'occupanti-dietro'], $dir);
$db->prepare('UPDATE post SET immagini = ?, modificato = ? WHERE id = 39')->execute([json_encode($vecchio), time()]);
echo 'post 39: ' . json_encode($vecchio) . "\n";
