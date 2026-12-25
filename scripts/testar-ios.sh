#!/bin/bash
# O mapa não é desenhado (src/fakegl.ts); o resto do app roda de verdade.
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
# App de comparação, usado só se o GPS do nosso não andar.
C=$(mktemp -d)/Controle.app; mkdir -p "$C"
cat > "$C/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.mappixel.controle</string><key>CFBundleExecutable</key><string>Controle</string>
<key>CFBundleName</key><string>Controle</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string>
<key>MinimumOSVersion</key><string>16.0</string><key>UILaunchScreen</key><dict/>
<key>NSLocationWhenInUseUsageDescription</key><string>teste</string><key>NSLocationAlwaysAndWhenInUseUsageDescription</key><string>teste</string>
</dict></plist>
P
xcrun -sdk iphonesimulator swiftc -parse-as-library -target "$(uname -m)-apple-ios16.0-simulator" "$(dirname "$0")/gps-controle.swift" -o "$C/Controle" \
  && codesign -s - "$C" && xcrun simctl install "$SIM" "$C" && xcrun simctl privacy "$SIM" grant location-always app.mappixel.controle || echo "sem app de comparação"
# A permissão só vale com certeza depois de reiniciar o simulador.
xcrun simctl privacy "$SIM" grant location-always "$ID"
xcrun simctl shutdown "$SIM"; xcrun simctl boot "$SIM"; xcrun simctl bootstatus "$SIM" -b > /dev/null
# Mede o GPS do próprio simulador com o app de comparação. Sem ele aberto de verdade, o resultado não vale.
controle() {
  ANDOU=
  local f="$OUT/controle-$1.txt" antes; : > "$f"
  for _ in 1 2 3; do
    xcrun simctl launch --console-pty --terminate-running-process "$SIM" app.mappixel.controle >> "$f" 2>&1 &
    for _ in $(seq 90); do grep -q "CONTROLE permissão" "$f" && break 2; sleep 1; done
  done
  grep -q "CONTROLE permissão" "$f" || { echo "comparação ($1): o app não abriu, sem conclusão"; return; }
  printf '%s\n' -3.7215,-38.5135 -3.7415,-38.5135 | xcrun simctl location "$SIM" start --speed=14 --interval=1 -
  sleep 3; antes=$(grep -c "CONTROLE posição" "$f"); sleep 30
  ANDOU=$(($(grep -c "CONTROLE posição" "$f") - antes))
  echo "comparação ($1): $ANDOU posições em 30 s; $(grep -m1 "CONTROLE permissão" "$f" | tr -d '\r')"
  xcrun simctl terminate "$SIM" app.mappixel.controle; xcrun simctl location "$SIM" clear
}
sleep 10; controle antes; ANTES=$ANDOU
# Pela entrada padrão, a latitude negativa não é confundida com uma opção.
printf '%s\n' -3.7215,-38.5135 -3.72151,-38.5135 | xcrun simctl location "$SIM" start --speed=0.1 --interval=1 -
INICIO=$(date '+%Y-%m-%d %H:%M:%S')
relatorio() {
  cp ~/Library/Logs/DiagnosticReports/*.ips "$OUT/" 2>/dev/null
  xcrun simctl spawn "$SIM" log show --start "$INICIO" --style compact --predicate '(process == "App" OR process CONTAINS "WebKit" OR process == "ReportCrash") AND (messageType == error OR messageType == fault OR eventMessage CONTAINS[c] "terminat" OR eventMessage CONTAINS[c] "crash" OR eventMessage CONTAINS[c] "unresponsive" OR eventMessage CONTAINS[c] "webgl")' 2>/dev/null | tail -400 > "$OUT/sistema.txt"
}
trap relatorio EXIT
foto() { xcrun simctl io "$SIM" screenshot "$OUT/$1.png" > /dev/null 2>&1; }
espera() { for _ in $(seq "$2"); do grep -q "AUTOTESTE $1\|AUTOTESTE FIM" "$LOG" && return 0; sleep 1; done; echo "não apareceu: $1"; return 1; }
# Logo depois de reiniciar, o simulador às vezes ignora a primeira abertura.
sleep 10
for _ in 1 2 3; do
  xcrun simctl launch --console-pty --terminate-running-process "$SIM" "$ID" >> "$LOG" 2>&1 &
  for _ in $(seq 120); do grep -q AUTOTESTE "$LOG" && break 2; sleep 1; done
  echo "o app não abriu; tentando de novo"; tail -3 "$LOG"
done
espera "mapa desenhado" 150 || { foto 1-sem-mapa; grep "AUTOTESTE\|terminated" "$LOG"; exit 1; }
sleep 2; foto 1-mapa
espera "plano" 180; sleep 1; foto 2-rota
espera "PRONTO PARA ANDAR" 60
TRAJETO=$(grep -m1 "AUTOTESTE TRAJETO" "$LOG" | grep -oE -- '-[0-9.]+,-[0-9.]+')
# shellcheck disable=SC2086
trajeto() { printf '%s\n' $TRAJETO | xcrun simctl location "$SIM" start --speed=14 --interval=1 -; }
posicoes() { grep -c '"accuracy"' "$LOG"; }
# No iOS 18, o simulador às vezes aceita o trajeto e não anda. As tentativas mostram se a falha é dele ou do app.
tenta() {
  local nome=$1 antes; shift; antes=$(posicoes); "$@"
  for _ in $(seq 40); do [ $(($(posicoes) - antes)) -ge 8 ] && break; sleep 1; done
  echo "GPS por $nome: $(($(posicoes) - antes)) posições"; [ $(($(posicoes) - antes)) -ge 8 ]
}
limpo() { xcrun simctl location "$SIM" clear; sleep 2; trajeto; }
pontos() { for i in $(seq 12); do xcrun simctl location "$SIM" set " -3.72$((150 + i)),-38.5135"; sleep 1; done; }
pronto() { xcrun simctl location "$SIM" run "Freeway Drive"; }
if ! { tenta trajeto trajeto || tenta "trajeto depois de limpar" limpo; }; then
  tenta "pontos soltos" pontos; tenta "percurso pronto da Apple" pronto
  foto 3-viagem
  controle depois
  xcrun simctl spawn "$SIM" log show --start "$INICIO" --style compact --predicate '(process == "locationd" OR process == "App") AND subsystem BEGINSWITH "com.apple.locationd" AND eventMessage CONTAINS[c] "mappixel"' 2>/dev/null | head -1500 > "$OUT/gps.txt"
  # Só é defeito do simulador se o app de comparação abriu e também ficou parado, antes e depois do nosso.
  if [ "$ANTES" = 0 ] && [ "$ANDOU" = 0 ] && [ "$(grep "AUTOTESTE FALHA" "$LOG" | grep -vc "demorou demais: andando")" = 0 ]; then
    echo "::warning::Viagem NÃO testada: o GPS deste simulador não anda nem no app de comparação. O resto passou."; exit 0
  fi
  echo "o trajeto não andou, e a comparação não culpa o simulador"; exit 1
fi
espera "PRONTO PARA FUNDO" 240; foto 3-viagem
grep -q "FALHA viagem" "$LOG" && { grep "AUTOTESTE\|denied" "$LOG" | grep -v TRAJETO; exit 1; }
xcrun simctl launch "$SIM" com.apple.Preferences > /dev/null; sleep 40; foto 4-segundo-plano
xcrun simctl launch "$SIM" "$ID" > /dev/null; sleep 4; foto 5-de-volta
espera "FIM" 240
grep "AUTOTESTE" "$LOG" | grep -v TRAJETO | tr -d '\r'
grep -q "AUTOTESTE FIM" "$LOG" && ! grep -q "AUTOTESTE FALHA" "$LOG"
