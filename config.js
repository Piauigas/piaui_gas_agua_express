// =====================================================
//  CONFIGURAÇÃO DA LOJA
// =====================================================
window.LOJA = {
  // URL do App da Web do Apps Script (termina em /exec)
  apiUrl: "https://script.google.com/macros/s/AKfycbytsbHqv5D96fBsoiF8Md4XiaiOwaTfNV53K8XLcsnwtwpTrsCC3qyni7po1CwhQ8cI/exec",

  nome: "Piauí Gás",
  slogan: "O gás que você pode confiar!",
  // WhatsApp com DDI + DDD + número, só dígitos
  whatsapp: "5511914578010",
  telefone: "(11) 91457-8010",

  // Horário de atendimento (0=domingo ... 6=sábado). Fora do horário o app avisa, mas deixa pedir.
  horario: {
    0: ["07:30", "13:00"],
    1: ["07:30", "20:00"],
    2: ["07:30", "20:00"],
    3: ["07:30", "20:00"],
    4: ["07:30", "20:00"],
    5: ["07:30", "20:00"],
    6: ["07:30", "20:00"]
  },
  tempoEntrega: "30 a 40 min",

  // Aparência dos produtos (nome, descrição, emoji, destaque).
  // >>> PREÇOS: NÃO mude aqui. O preço oficial fica no Code.gs (tabela PRODUTOS)
  //     e o app baixa de lá. O "preco" abaixo só é usado se a planilha estiver fora do ar.
  produtos: [
    { id: "gas",       nome: "Gás P13",               desc: "Botijão 13 kg (troca)",    preco: 128.00, emoji: "🔥", destaque: true,  aguas: 0 },
    { id: "agua",      nome: "Água 20L",              desc: "Galão 20 litros (troca)",  preco: 15.00,  emoji: "💧", destaque: true,  aguas: 1 },
    { id: "1gas1agua", nome: "Combo 1 Gás + 1 Água",  desc: "P13 + 1 galão 20L",        preco: 142.00, emoji: "⚡", destaque: false, aguas: 1 },
    { id: "1gas2agua", nome: "Combo 1 Gás + 2 Águas", desc: "P13 + 2 galões 20L",       preco: 157.00, emoji: "⚡", destaque: false, aguas: 2 }
  ],
  qtdMax: 22, // 20 pagas + 2 grátis

  pagamentos: ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito"],
  chavePix: "seu-pix@email.com",

  // Fidelidade SOMENTE PARA ÁGUA (regras calculadas pela planilha)
  fidelidade: {
    ativo: true,
    meta: 10,
    premio: "1 Água 20L grátis"
  }
};
