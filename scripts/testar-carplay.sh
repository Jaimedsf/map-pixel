#!/bin/bash
# Usa o iOS 26.2: nos simuladores 26.4 e 26.5, o CarPlay da Apple cai com qualquer app de mapas.
# (github.com/organicmaps/organicmaps/pull/13507)
# Liga a tela do CarPlay no iPhone simulado, abre o app nela e fotografa uma viagem. Uso: testar-carplay.sh App.app pasta
set -uo pipefail
APP=$1 OUT=$2 ID=app.mappixel LOG=$2/registro.txt AQUI=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$OUT"; : > "$LOG"
swiftc "$AQUI/tocar.swift" -o /tmp/tocar && swiftc "$AQUI/achar-texto.swift" -o /tmp/achar-texto || exit 1
python3 -m venv /tmp/py && /tmp/py/bin/pip -q install pillow numpy
SIM=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']
l=[(k,x) for k,v in d.items() if k.endswith('iOS-26-2') for x in v if x['name'].startswith('iPhone')]
k,x=sorted(l,key=lambda t:([int(n) for n in t[0].split('iOS-')[1].split('-')],'Pro' not in t[1]['name']))[-1]
print(k,x['name'],file=sys.stderr);print(x['udid'])")
xcrun simctl boot "$SIM"; xcrun simctl bootstatus "$SIM" -b > /dev/null
xcrun simctl install "$SIM" "$APP" || exit 1
xcrun simctl privacy "$SIM" grant location-always "$ID"
xcrun simctl spawn "$SIM" defaults write "Apple Global Domain" AppleLanguages -array pt-BR
xcrun simctl spawn "$SIM" defaults write "Apple Global Domain" AppleLocale pt_BR
xcrun simctl shutdown "$SIM"; xcrun simctl boot "$SIM"; xcrun simctl bootstatus "$SIM" -b > /dev/null
trap 'cp ~/Library/Logs/DiagnosticReports/*.ips "$OUT/" 2>/dev/null; screencapture -x "$OUT/mesa-fim.png"' EXIT

carro() { xcrun simctl io "$SIM" screenshot --display=external "$OUT/$1.png" > /dev/null 2>"$OUT/erro-foto.txt" || { echo "sem foto do carro: $1"; cat "$OUT/erro-foto.txt"; }; }
fone() { xcrun simctl io "$SIM" screenshot --display=internal "$OUT/$1.png" > /dev/null 2>&1; }
# Se o app fechar no meio, para na hora: o resto do teste não diria nada.
vivo() { [ -z "${P_APP:-}" ] || kill -0 "$P_APP" 2>/dev/null || { echo "::error::o app fechou sozinho; o relatório está nos arquivos"; sleep 20; exit 1; }; }
espera() { for _ in $(seq "$2"); do grep -q "$1" "$LOG" && return 0; vivo; grep -q "AUTOTESTE FIM" "$LOG" && break; sleep 1; done; echo "não apareceu: $1"; return 1; }
trajeto() { xcrun simctl location "$SIM" start --speed=14 --interval=1 -; }

open -a "$(xcode-select -p)/Applications/Simulator.app" --args -CurrentDeviceUDID "$SIM"; sleep 25
osascript <<'A' 2>&1
tell application "Simulator" to activate
delay 2
tell application "System Events" to tell process "Simulator"
  set nomes to name of every menu item of menu 1 of menu item "External Displays" of menu 1 of menu bar item "I/O" of menu bar 1
  log nomes
  click menu item "CarPlay" of menu 1 of menu item "External Displays" of menu 1 of menu bar item "I/O" of menu bar 1
end tell
A
sleep 20
xcrun simctl io "$SIM" enumerate 2>&1 | grep -iE "class|display|size|name" | head -40
screencapture -x "$OUT/mesa.png"; carro 1-carro-inicio

printf '%s\n' -3.7215,-38.5135 -3.72151,-38.5135 | xcrun simctl location "$SIM" start --speed=0.1 --interval=1 -
for _ in 1 2 3; do
  xcrun simctl launch --console-pty --terminate-running-process "$SIM" "$ID" >> "$LOG" 2>&1 &
  ABRIU=$!; espera AUTOTESTE 120 && break
done
P_APP=$ABRIU
espera "PRONTO PARA ANDAR" 300; fone 2-iphone

janela() { osascript -e 'tell application "System Events" to tell process "Simulator" to get {name, position, size} of every window' 2>&1; }
echo "janelas: $(janela)"
# Acha o ícone do app na tela do carro e toca nele.
[ -f "$OUT/3-carro-menu.png" ] || carro 3-carro-menu
ABERTO=0
for tentativa in 1 2 3 4; do
  carro 3-carro-menu
  osascript -e 'tell application "System Events" to tell process "Simulator" to perform action "AXRaise" of (first window whose name contains "CarPlay")' 2>&1
  R=$(osascript -e 'tell application "System Events" to tell process "Simulator" to get {position, size} of (first window whose name contains "CarPlay")' 2>&1)
  echo "janela do carro: $R"
  P=$(/tmp/py/bin/python "$AQUI/achar-icone.py" "$OUT/3-carro-menu.png" "$APP" "$R") && echo "ícone: $P" || { echo "sem ícone grande: o app está aberto"; ABERTO=1; break; }
  # shellcheck disable=SC2086
  /tmp/tocar $P; sleep 12; carro "4-carro-toque-$tentativa"; screencapture -x "$OUT/mesa-toque-$tentativa.png"
done
[ $ABERTO = 1 ] && echo "TELA DO CARRO: aberta" || echo "TELA DO CARRO: não abriu"

grep -m1 "AUTOTESTE TRAJETO" "$LOG" | grep -oE -- '-[0-9.]+,-[0-9.]+' | trajeto
espera "PRONTO PARA FUNDO" 240; carro 5-carro-viagem; fone 5-iphone
xcrun simctl launch "$SIM" com.apple.Preferences > /dev/null; sleep 12; carro 6-carro-fundo-1; sleep 15; carro 6-carro-fundo-2; fone 6-iphone
xcrun simctl launch "$SIM" "$ID" > /dev/null
espera "ALERTA DE EXEMPLO" 120; sleep 6
for n in 1 2 3; do carro "7-carro-alerta-$n"; sleep 11; done

# Toca num texto da tela do carro, achado por leitura da foto.
toca() {
  local n
  for n in 1 2 3; do
    carro "$2"; P=$(/tmp/achar-texto "$OUT/$2.png" "$1" "$R") && { echo "toque em $1: $P"; /tmp/tocar $P; return 0; }
    sleep 4
  done
  echo "não achei na tela: $1"; return 1
}
R=$(osascript -e 'tell application "System Events" to tell process "Simulator" to get {position, size} of (first window whose name contains "CarPlay")' 2>&1)
espera "PRONTO PARA DESTINOS" 60 && { toca Destinos 8-carro-livre; sleep 5; toca Theatro 9-carro-destinos; }
espera "PRONTO PARA VOZ" 190; sleep 2; carro 10-carro-destino-viagem
# O botão da voz fica na borda direita; tenta de cima para baixo até o app sentir o toque.
voz() {
  local antes y; antes=$(grep -c "CARPLAY voz" "$LOG")
  for y in $VOZ; do
    /tmp/tocar $(echo "$R" | awk -F', ' -v y="$y" '{printf "%d %d", $1+$3/2+(755-400)/2, $2+$4/2+21+(y-240)/2}'); sleep 2
    [ "$(grep -c "CARPLAY voz" "$LOG")" -gt "$antes" ] && { VOZ=$y; echo "voz: tocou em y=$y"; return 0; }
  done
  echo "não achei o botão da voz"; return 1
}
VOZ="435 405 375 345 60 90 120 240"
voz; espera "VOZ DESLIGADA" 20; sleep 1; carro 11-carro-sem-voz; voz
for i in 0 1 2 3 4 5; do espera "MUNDO $i" 60; sleep 4; carro "12-carro-mundo-$i"; done
espera "AUTOTESTE FIM" 60
grep "AUTOTESTE\|\"on\"" "$LOG" | grep -v TRAJETO | tr -d '\r'
grep CARPLAY "$LOG"
# O alerta de radar precisa aparecer nas três vezes.
[ $ABERTO = 1 ] && [ "$(grep -c "CARPLAY alerta na tela" "$LOG")" -ge 3 ] && ! grep -q "AUTOTESTE FALHA" "$LOG"
