# Map Pixel

Navegação GPS de verdade com cara de videogame, em português. Funciona no navegador e pode ser
instalada no celular como um app.

**Abrir o app: https://map-pixel.vercel.app**

<img src="docs/fotos/mundo-pixel.webp" width="200" alt="Mapa de Fortaleza no mundo Pixel">
<img src="docs/fotos/rota.webp" width="200" alt="Rota traçada, com tempo e distância">
<img src="docs/fotos/velocidade-16x.webp" width="200" alt="Navegação simulada a 16x">
<img src="docs/fotos/personagens.webp" width="200" alt="Escolha de personagem">

## O que ele faz

- **Seis mundos:** Pixel, Quadrinhos, Terra Devastada, Velocidade, Arcade e Cidade Cyber.
- **Personagens:** cada mundo tem os seus, como o gato laranja e a gata tricolor no Pixel.
- **Navegação curva a curva:** distância, hora de chegada, velocímetro, limite da via (quando
  há esse dado) e nova rota se você sair do caminho.
- **Três copilotos:** Bia Bloco, Capitão Maré e Unidade 7 falam as instruções em português.
- **Busca com sugestões:** ruas, lugares e endereços com número aparecem enquanto você digita,
  com a distância de cada um.
- **Radares fixos:** aparecem no mapa e o copiloto avisa antes de cada um no seu caminho.
  Acima do limite, um alerta vermelho mostra sua velocidade e some quando você reduz.
- **Funciona sem internet:** ao traçar a rota, o app salva o mapa do caminho e do destino. Também dá
  para salvar a região inteira nos ajustes.
- **Últimos destinos:** ficam guardados só no seu aparelho e podem ser apagados.
- **Simulação:** percorre a rota sem sair de casa, em 1x, 4x, 8x ou 16x.

## Como usar

1. Abra o link no celular e permita a localização.
2. Para instalar no iPhone: Safari → Compartilhar → **Adicionar à Tela de Início**.
3. Toque em **Para onde?** e digite o destino. Também dá para segurar o dedo em um ponto do mapa.
4. Escolha o lugar e toque em **Traçar rota**.
5. Toque em **Iniciar** para navegar ou em **Simular** para ver a viagem.

| Para | Faça |
| --- | --- |
| Trocar de mundo | botão de camadas; durante a viagem, cada toque passa para o próximo |
| Trocar de personagem | toque no seu personagem no mapa |
| Trocar de copiloto ou desligar a voz | botão de ajustes, na barra de busca |
| Salvar a região ou apagar mapas salvos | botão de ajustes → Mapa sem internet |
| Voltar a câmera para você | botão da setinha |

Se estiver dirigindo, configure tudo antes de sair e siga sempre a sinalização da via.

## Fotos

### Os seis mundos

<img src="docs/fotos/mundo-pixel.webp" width="200" alt="Mundo Pixel">
<img src="docs/fotos/mundo-quadrinhos.webp" width="200" alt="Mundo Quadrinhos">
<img src="docs/fotos/mundo-devastada.webp" width="200" alt="Mundo Terra Devastada">
<img src="docs/fotos/mundo-velocidade.webp" width="200" alt="Mundo Velocidade">
<img src="docs/fotos/mundo-arcade.webp" width="200" alt="Mundo Arcade">
<img src="docs/fotos/mundo-cyber.webp" width="200" alt="Mundo Cidade Cyber">

### Viagem, radares e mapa salvo

<img src="docs/fotos/beberibe.webp" width="200" alt="Viagem de Fortaleza a Beberibe com 33 radares">
<img src="docs/fotos/caminho-salvo.webp" width="200" alt="Rota com o mapa do caminho salvo">
<img src="docs/fotos/reduza.webp" width="200" alt="Alerta vermelho de velocidade perto de um radar">
<img src="docs/fotos/radar.webp" width="200" alt="Aviso de radar durante a simulação">

O radar das três últimas fotos é um exemplo de teste, não um equipamento real.

### Busca, destinos e copilotos

<img src="docs/fotos/sugestoes-numero.webp" width="200" alt="Sugestões com endereço e distância">
<img src="docs/fotos/recentes.webp" width="200" alt="Últimos destinos">
<img src="docs/fotos/copilotos.webp" width="200" alt="Escolha de copiloto">

## Privacidade

Não há cadastro nem servidor próprio. Preferências e últimos destinos ficam no aparelho. Para
mostrar o mapa, buscar e traçar rotas, a região vista, o texto buscado, os pontos escolhidos e
sua posição são enviados aos serviços abaixo.

## Para desenvolver

```bash
npm install
npm run dev        # desenvolvimento
npm test           # testes do núcleo e dos estilos
npm run build && npm run test:e2e   # percorre o app em Fortaleza; precisa do Playwright e de internet
```

Feito com TypeScript, Vite e MapLibre GL. A localização só funciona em `https://` ou `localhost`.
O que entra no `main` é publicado automaticamente pela Vercel.

| Pasta | Conteúdo |
| --- | --- |
| `src/nav` | rota, progresso, copilotos |
| `src/services` | busca, rotas, sugestões, GPS e voz |
| `src/art`, `src/map`, `src/themes.ts` | ícones, personagens e estilo de cada mundo |
| `src/app`, `src/main.ts` | mapa e telas |
| `tests`, `e2e` | testes do núcleo e percursos no navegador |

## Serviços

| Uso | Serviço | Observação |
| --- | --- | --- |
| Mapa | OpenFreeMap | dados © OpenStreetMap, esquema OpenMapTiles |
| Busca | Nominatim (OpenStreetMap) | até 1 pedido por segundo no total, sem busca a cada letra |
| Radares | OpenStreetMap | lista do Brasil em `public/radares.json`, renovada toda semana por `.github/workflows/radares.yml` |
| Rotas e limites | Valhalla (FOSSGIS) | servidor público, uso moderado |

Os downloads do mapa seguem as regras do OpenFreeMap: iniciados pela pessoa, até 3.000 blocos e 48 MB,
com no máximo 4 pedidos simultâneos (`src/services/tiles.ts`).

Antes de um lançamento comercial, troque busca e rotas por um plano pago ou servidor próprio
(endereços em `src/services/api.ts`). Fontes: OFL. Ícones Maki: CC0. Ícones de pixel: próprios.

As sugestões ao digitar são montadas no próprio celular com os blocos do mapa em volta
(`src/services/nearby.ts`, cerca de 5 MB na primeira busca). O Nominatim só é chamado ao tocar em Buscar ou
em um endereço com número, para confirmar a posição da casa (`findHouse`).

## Limites conhecidos

Sem CarPlay ou trânsito ao vivo. Sem internet, valem os mapas e as últimas 5 rotas salvas; uma rota
nova ou o recálculo precisam de conexão. Radares vêm do OpenStreetMap: podem faltar, ter mudado de
lugar ou valer para o outro sentido da via. A navegação para se a tela apagar. O limite de
velocidade só aparece onde o OpenStreetMap tem o dado: siga sempre a sinalização da via.

## Outro projeto nesta pasta

`jogos/vao/index.html` é o **Vão**, um jogo de queda sem fim entre estruturas fractais. É um arquivo só,
independente do Map Pixel: abra no navegador para jogar. Ele não entra no app publicado.
