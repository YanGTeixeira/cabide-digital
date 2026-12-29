/**
 * Os jornais que o site inventa para as capas comemorativas. Nenhum existe: cada época tem o seu, com o visual e os
 * anúncios do tempo. Os textos daqui são parte da arte, por isso ficam em português em todos os idiomas.
 */
export type Era = 'lead' | 'linotype' | 'offset' | 'color' | 'digital' | 'screen';
interface Paper {
  era: Era;
  until: number;
  name: string;
  motto: string;
  notes: string;
  facts: string;
  ads: [string, string][];
}

export const PAPERS: Paper[] = [
  {
    era: 'lead',
    until: 1949,
    name: 'O Arauto Sportivo',
    motto: 'Orgam dos amigos do nobre sport bretão',
    notes: 'Telegrammas',
    facts: 'O match em resumo',
    ads: [
      ['Elixir Cabideiro', 'Fortalece a memoria do torcedor. Um calice antes do match e outro depois da victoria.'],
      ['Alfaiataria Listrada', 'Camisas de fino algodão, em qualquer côr, comtanto que seja a do seu club.'],
      ['Perdeu-se', 'uma bola de couro, na rua de cima. Gratifica-se a quem devolver antes de domingo.'],
    ],
  },
  {
    era: 'linotype',
    until: 1971,
    name: 'Folha da Arquibancada',
    motto: 'O matutino de quem viu o jôgo de pé',
    notes: 'Pelo mundo',
    facts: 'Ficha técnica',
    ads: [
      ['Rádio Maravilha', 'Seis válvulas! O gol chega em sua casa antes de chegar à do vizinho.'],
      ['Camisaria do Torcedor', 'Colarinho firme e listra que não desbota, faça sol ou faça chuva.'],
      ['Troca-se', 'camisa listrada, número 3, por outra igual, número 5. Motivo: almôço de domingo.'],
    ],
  },
  {
    era: 'offset',
    until: 1984,
    name: 'Tribuna da Geral',
    motto: 'O jornal que grita gol',
    notes: 'Deu no telex',
    facts: 'A ficha do jogo',
    ads: [
      ['TV Telegol em cores', 'Agora o azul é azul mesmo. Vinte e quatro prestações e nenhum chuvisco.'],
      ['Discoteca do Alambrado', 'O LP com os melhores gritos da arquibancada. Lado B: só vaias.'],
      ['Vende-se', 'radinho de pilha, pouco uso, só sofreu nas finais.'],
    ],
  },
  {
    era: 'color',
    until: 1999,
    name: 'Diário do Alambrado',
    motto: 'Colado no jogo',
    notes: 'Giro',
    facts: 'Raio-x da partida',
    ads: [
      ['Locadora Fita & Gol', 'Leve três jogos e devolva na segunda. Favor rebobinar.'],
      ['Bip-Bola', 'O pager que apita quando seu time marca. Pilha não inclusa.'],
      ['Troco', 'figurinha brilhante por duas comuns e um abraço.'],
    ],
  },
  {
    era: 'digital',
    until: 2012,
    name: 'Jornal da Marquise',
    motto: 'Esporte todo dia',
    notes: 'Também foi notícia',
    facts: 'Como foi',
    ads: [
      ['Lan house Escanteio', 'Uma hora no computador e o resultado de todos os jogos.'],
      ['Toque polifônico', 'O grito da sua torcida no celular. Envie GOL e espere carregar.'],
    ],
  },
  {
    era: 'screen',
    until: Infinity,
    name: 'Travessão',
    motto: 'O jogo no detalhe',
    notes: 'Mais do dia',
    facts: 'O jogo em dados',
    ads: [
      ['Café da Revisão', 'A gente confere seu pedido no monitor antes de servir.'],
      ['Cabide Esperto', 'Avisa quando a camisa da sorte ainda está no varal.'],
    ],
  },
];

export const paperOf = (date: string) => PAPERS.find((p) => Number(date.slice(0, 4)) <= p.until)!;
