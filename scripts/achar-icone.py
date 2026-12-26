"""Procura o ícone do app na foto da tela do carro e diz onde tocar na mesa do Mac. Uso: foto App.app "x, y, largura, altura" """
import glob, re, sys
import numpy as np
from PIL import Image

foto = Image.open(sys.argv[1]).convert('RGB')
icone = Image.open('public/icon-512.png').convert('RGB')
x, y, w, h = [int(n) for n in re.findall(r'-?\d+', sys.argv[3])][:4]
k = 4
tela = np.asarray(foto.resize((foto.width // k, foto.height // k), Image.BOX), dtype=np.float32)
melhor = (1e9, 0, 0, 0)
for lado in range(foto.height // k // 6, foto.height // k // 3):  # maior que o da barra lateral
    m = np.asarray(icone.resize((lado, lado), Image.BOX), dtype=np.float32)
    b = lado // 5  # sem os cantos arredondados
    m = m[b:-b, b:-b]
    jan = np.lib.stride_tricks.sliding_window_view(tela, m.shape)[:, :, 0]
    erro = np.abs(jan - m).mean(axis=(2, 3, 4))
    i = np.unravel_index(erro.argmin(), erro.shape)
    if erro[i] < melhor[0]: melhor = (float(erro[i]), i[1] + m.shape[1] / 2, i[0] + m.shape[0] / 2, lado)
print(f'erro {melhor[0]:.1f}, lado {melhor[3] * k}', file=sys.stderr)
if melhor[0] > 20: sys.exit('ícone não encontrado')
# A tela fica no centro da janela, em meia escala, abaixo da barra de título.
print(round(x + w / 2 + (melhor[1] * k - foto.width / 2) / 2), round(y + h / 2 + 21 + (melhor[2] * k - foto.height / 2) / 2))
