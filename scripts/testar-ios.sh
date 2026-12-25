#!/bin/bash
# Instala o app num iPhone simulado e acompanha o autoteste (src/selftest.ts). Uso: [IOS=18] testar-ios.sh App.app pasta
set -uo pipefail
APP=$1 OUT=$2 ID=app.mappixel LOG=$2/registro.txt
mkdir -p "$OUT"; : > "$LOG"
SIM=$(xcrun simctl list devices available -j | python3 -c "
import json,os,sys
d=json.load(sys.stdin)['devices']
l=[(k,x) for k,v in d.items() if 'iOS-'+os.environ.get('IOS','') in k for x in v if x['name'].startswith('iPhone')]
k,x=sorted(l,key=lambda t:([int(n) for n in t[0].split('iOS-')[1].split('-')],'Pro' not in t[1]['name']))[-1]
print(k,x['name'],file=sys.stderr);print(x['udid'])")
xcrun simctl boot "$SIM"; xcrun simctl bootstatus "$SIM" -b > /dev/null
xcrun simctl install "$SIM" "$APP" || exit 1
xcrun simctl privacy "$SIM" grant location "$ID"
xcrun simctl privacy "$SIM" grant location com.apple.mobilesafari
# Latitude negativa: "--" impede que ela seja lida como opção.
xcrun simctl location "$SIM" set -- -3.7215,-38.5135 || printf '%s\n' -3.7215,-38.5135 -3.72151,-38.5135 | xcrun simctl location "$SIM" start --speed=1 -
INICIO=$(date '+%Y-%m-%d %H:%M:%S')
relatorio() {
  cp ~/Library/Logs/DiagnosticReports/*.ips "$OUT/" 2>/dev/null
  xcrun simctl spawn "$SIM" log show --start "$INICIO" --style compact --predicate '(process == "App" OR process CONTAINS "WebKit" OR process == "ReportCrash") AND (messageType == error OR messageType == fault OR eventMessage CONTAINS[c] "terminat" OR eventMessage CONTAINS[c] "crash" OR eventMessage CONTAINS[c] "unresponsive" OR eventMessage CONTAINS[c] "webgl")' 2>/dev/null | tail -400 > "$OUT/sistema.txt"
}
trap relatorio EXIT
foto() { xcrun simctl io "$SIM" screenshot "$OUT/$1.png" > /dev/null 2>&1; }
espera() { for _ in $(seq "$2"); do grep -q "AUTOTESTE $1\|AUTOTESTE FIM" "$LOG" && return 0; sleep 1; done; echo "não apareceu: $1"; return 1; }
# Comparação: o site publicado, no Safari do mesmo simulador.
xcrun simctl openurl "$SIM" https://map-pixel.vercel.app; sleep 45; foto 0-safari
xcrun simctl terminate "$SIM" com.apple.mobilesafari
xcrun simctl launch --console-pty --terminate-running-process "$SIM" "$ID" >> "$LOG" 2>&1 &
espera "mapa desenhado" 100 || { foto 1-sem-mapa; grep "AUTOTESTE\|terminated" "$LOG"; exit 1; }
sleep 2; foto 1-mapa
espera "plano" 180; sleep 1; foto 2-rota
espera "PRONTO PARA ANDAR" 60
TRAJETO=$(grep -m1 "AUTOTESTE TRAJETO" "$LOG" | grep -oE -- '-[0-9.]+,-[0-9.]+')
# shellcheck disable=SC2086
[ -n "$TRAJETO" ] && printf '%s\n' $TRAJETO | xcrun simctl location "$SIM" start --speed=14 --interval=1 -
espera "PRONTO PARA FUNDO" 90; foto 3-viagem
xcrun simctl launch "$SIM" com.apple.Preferences > /dev/null; sleep 40; foto 4-segundo-plano
xcrun simctl launch "$SIM" "$ID" > /dev/null; sleep 4; foto 5-de-volta
espera "FIM" 60
grep "AUTOTESTE" "$LOG" | grep -v TRAJETO | tr -d '\r'
grep -q "AUTOTESTE FIM" "$LOG" && ! grep -q "AUTOTESTE FALHA" "$LOG"
