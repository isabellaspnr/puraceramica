<?php
// Live-Status der Workshop-Termine aus SimplyBook.
// Der API-Schlüssel liegt außerhalb der Website: simplybook-key.txt, eine Ebene über public_html.
declare(strict_types=1);
const FIRMA = 'puraceramicalisboa';
const FRISCH = 900;          // 15 Minuten: so lange gilt eine Antwort
const VERALTET = 3600;       // bis 1 Stunde: alte Antwort zeigen, im Hintergrund erneuern
const TAGESLIMIT = 3500;     // SimplyBook erlaubt 5000 Anfragen pro Tag
$api = getenv('SB_API') ?: 'https://user-api.simplybook.it';
$privat = dirname(__DIR__, 2);
$cacheDatei = (is_writable($privat) ? $privat : sys_get_temp_dir()) . '/simplybook-cache.json';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function antwort(array $daten): void { echo json_encode($daten, JSON_UNESCAPED_SLASHES); }

function rpc(string $url, string $methode, array $params, array $kopf, array &$c): mixed {
  $c['anfragen'] = ($c['anfragen'] ?? 0) + 1;
  $h = curl_init($url);
  curl_setopt_array($h, [
    CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_HTTPHEADER => array_merge(['Content-Type: application/json'], $kopf),
    CURLOPT_POSTFIELDS => json_encode(['jsonrpc' => '2.0', 'method' => $methode, 'params' => $params, 'id' => 1]),
  ]);
  $text = curl_exec($h); $code = curl_getinfo($h, CURLINFO_HTTP_CODE); curl_close($h);
  $j = is_string($text) ? json_decode($text, true) : null;
  if (!is_array($j)) throw new RuntimeException("$methode: keine Antwort ($code)");
  if (isset($j['error'])) throw new RuntimeException("$methode: " . ($j['error']['message'] ?? 'Fehler'));
  return $j['result'] ?? null;
}

function abfragen(string $api, string $key, array &$c): array {
  $plan = json_decode((string) @file_get_contents(__DIR__ . '/plan.json'), true);
  if (!is_array($plan)) throw new RuntimeException('plan.json fehlt');
  $jetzt = new DateTimeImmutable('now', new DateTimeZone('Europe/Lisbon'));
  $plan = array_values(array_filter($plan, fn($p) => $p['date'] . ' ' . $p['start'] > $jetzt->format('Y-m-d H:i')));
  $kopf = ['X-Company-Login: ' . FIRMA, 'X-Token: ' . rpc("$api/login", 'getToken', [FIRMA, $key], [], $c)];

  $proService = [];
  foreach ($plan as $p) $proService[$p['service']][$p['date']][] = $p['start'];
  $services = [];
  foreach (rpc($api, 'getEventList', [], $kopf, $c) as $s) $services[(string) $s['id']] = $s;

  // Schließtage des Studios, einmal pro Monat
  $zu = [];
  foreach (array_unique(array_map(fn($p) => substr($p['date'], 0, 7), $plan)) as $monat) {
    [$j, $m] = array_map('intval', explode('-', $monat));
    foreach ((array) rpc($api, 'getWorkCalendar', [$j, $m, null], $kopf, $c) as $tag => $t)
      if (is_array($t) && (int) ($t['is_day_off'] ?? 0) === 1) $zu[$tag] = true;
  }

  $status = [];
  foreach ($proService as $id => $tage) {
    $id = (string) $id; ksort($tage); $frei = []; $bis = '';
    foreach (array_keys($tage) as $tag) {
      if ($tag <= $bis) continue;
      $bis = (new DateTimeImmutable($tag))->modify('+13 days')->format('Y-m-d');
      foreach ((array) rpc($api, 'getStartTimeMatrix', [$tag, $bis, $id, null, 1], $kopf, $c) as $d => $zeiten)
        foreach ((array) $zeiten as $z) $frei["$d|" . substr($z, 0, 5)] = true;
    }
    $dauer = (int) ($services[$id]['duration'] ?? 120);
    $anbieter = array_keys((array) ($services[$id]['unit_map'] ?? []));
    foreach ($tage as $tag => $starts) foreach ($starts as $start) {
      $k = "$id|$tag|$start";
      if (isset($frei["$tag|$start"])) { $status[$k] = 'frei'; continue; }
      if (isset($zu[$tag])) { $status[$k] = 'zu'; continue; }
      // Nur „voll“, wenn SimplyBook in dieser Zeit wirklich eine Buchung meldet
      $status[$k] = 'unklar';
      $von = strtotime("$tag $start UTC"); $ende = $von + $dauer * 60;
      foreach ($anbieter as $u) {
        $r = rpc($api, 'getReservedTimeIntervals', [$tag, $tag, $id, $u, 1], $kopf, $c);
        foreach ((array) ($r[$tag] ?? []) as $gruppe) {
          if (($gruppe['type'] ?? '') !== 'reserved') continue;
          foreach ((array) ($gruppe['intervals'] ?? []) as $i)
            if (strtotime("$tag {$i['from']} UTC") < $ende && strtotime("$tag {$i['to']} UTC") > $von) $status[$k] = 'voll';
        }
      }
    }
  }
  return $status;
}

$c = json_decode((string) @file_get_contents($cacheDatei), true) ?: [];
$alter = time() - ($c['stand'] ?? 0);
$zeigen = fn(array $c) => antwort(['ok' => isset($c['status']) && time() - $c['stand'] < 6 * 3600, 'stand' => gmdate('c', $c['stand'] ?? 0), 'termine' => (object) ($c['status'] ?? []), 'hinweis' => $c['fehler'] ?? null]);

$planNeu = ($c['plan'] ?? '') !== @md5_file(__DIR__ . '/plan.json');
if ($alter < FRISCH && !$planNeu) { $zeigen($c); exit; }
if ($alter < VERALTET && !$planNeu) {
  $zeigen($c);
  if (function_exists('litespeed_finish_request')) litespeed_finish_request();
  elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
}
$schonGezeigt = $alter < VERALTET && !$planNeu;
ignore_user_abort(true); @set_time_limit(90);

$sperre = @fopen($cacheDatei . '.lock', 'c');
if (!$sperre || !flock($sperre, LOCK_EX | LOCK_NB)) { if (!$schonGezeigt) $zeigen($c); exit; }

$heute = gmdate('Y-m-d');
if (($c['tag'] ?? '') !== $heute) { $c['tag'] = $heute; $c['anfragen'] = 0; }
$key = trim((string) @file_get_contents("$privat/simplybook-key.txt"));
try {
  if ($key === '') throw new RuntimeException('Schlüssel fehlt');
  if (time() - ($c['fehlerZeit'] ?? 0) < 120) throw new RuntimeException($c['fehler'] ?? 'Pause nach Fehler');
  if ($c['anfragen'] >= TAGESLIMIT) throw new RuntimeException('Tageslimit erreicht');
  $c['status'] = abfragen($api, $key, $c);
  $c['stand'] = time(); $c['plan'] = @md5_file(__DIR__ . '/plan.json'); $c['fehler'] = null; $c['fehlerZeit'] = 0;
} catch (Throwable $e) {
  $c['fehler'] = $e->getMessage();
  if ($key !== '' && time() - ($c['fehlerZeit'] ?? 0) >= 120) $c['fehlerZeit'] = time();
}
@file_put_contents($cacheDatei, json_encode($c), LOCK_EX);
if (!$schonGezeigt) $zeigen($c);
