import { describe, expect, it } from 'vitest'
import { addTo, suggest, type Entry } from '../src/services/nearby'

const me: [number, number] = [-38.51, -3.72]
const index = new Map<string, Entry>()
addTo(index, 'poi', 'Theatro José de Alencar', [-38.53, -3.73], 'theatre')
addTo(index, 'poi', 'Farmácia Pague Menos', [-38.55, -3.75], 'pharmacy')
addTo(index, 'poi', 'Farmácia Pague Menos', [-38.511, -3.721], 'pharmacy')
addTo(index, 'street', 'Avenida Barão de Studart', [-38.50, -3.75])
addTo(index, 'street', 'Avenida Barão de Studart', [-38.505, -3.73])
addTo(index, 'street', 'Rua São Paulo', [-38.52, -3.72])
const names = (q: string) => suggest(index.values(), q, me).map((p) => p.name)

describe('sugestões', () => {
  it('ignora acento, maiúscula e grafia antiga', () => {
    expect(names('jose de alen')).toEqual(['Theatro José de Alencar'])
    expect(names('teatro jose')).toEqual(['Theatro José de Alencar'])
    expect(names('sao pa')).toEqual(['Rua São Paulo'])
  })
  it('põe o mais perto primeiro', () => {
    const [a, b] = suggest(index.values(), 'pague', me)
    expect(a.at).toEqual([-38.511, -3.721]); expect(b.at).toEqual([-38.55, -3.75])
  })
  it('aceita abreviação, tipo de via trocado e número', () => {
    for (const q of ['av barao', 'r. barao de studart', 'rua barao de studart 505', 'barao de studart 505']) expect(names(q)).toEqual(['Avenida Barão de Studart'])
  })
  it('usa o trecho da rua mais próximo', () => expect(suggest(index.values(), 'studart', me)[0].at).toEqual([-38.505, -3.73]))
  it('não inventa resultado', () => { expect(names('xyz')).toEqual([]); expect(names('  ')).toEqual([]); expect(names('505')).toEqual([]) })
})
