# Map Pixel: desenho

**Intenção.** Navegação GPS real com cara de videogame, no estilo do Mapsy (referência de estilo e
funções; arte, textos, personagens e nome são próprios, sem marcas de jogos).

**Objetivos.** Mapa em tela cheia; seis mundos (Pixel primeiro e mais caprichado, Quadrinhos, Terra
Devastada, Velocidade, Arcade, Cidade Cyber) que trocam mapa, fonte, ícones, seta e interface; busca de
destino por texto e voz; rota com distância e tempo; navegação com próxima curva, velocidade, limite
quando houver dado, chegada, voz em português e recálculo; três copilotos; simulação de rota.

**Fora da v1.** CarPlay, login, pagamento, trânsito ao vivo, mapas offline, vozes de ator, minimapa redondo.

**Limites.** Site instalável: a navegação depende da tela acesa. Serviços públicos gratuitos têm limite
de uso; lançamento comercial exige plano pago ou servidor próprio.

## Abordagens
1. **Site instalável (escolhida pelo usuário):** iPhone e Android por link, sem loja. Sem CarPlay.
2. App nativo iOS: CarPlay e GPS em segundo plano, mas exige Mac, conta paga e autorização da Apple.

## Como (decisões do construtor)
- Vite, TypeScript, MapLibre GL, sem framework de interface.
- Mapa: OpenFreeMap (esquema OpenMapTiles). Busca: Nominatim, só ao confirmar (o Photon recusou os pedidos do app). Rotas e limites de velocidade: Valhalla (FOSSGIS).
- Texturas e ícones de pixel gerados por código; ícones dos demais mundos: Maki (CC0); fontes: Fontsource (OFL).
