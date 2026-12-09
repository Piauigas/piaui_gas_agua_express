// =====================================================
//  CONFIGURAÇÃO DA LOJA
// =====================================================
window.LOJA = {
  // URL do App da Web do Apps Script (termina em /exec)
  apiUrl: "https://script.google.com/macros/s/AKfycbytsbHqv5D96fBsoiF8Md4XiaiOwaTfNV53K8XLcsnwtwpTrsCC3qyni7po1CwhQ8cI/exec",

  nome: "Piauí Gás",
  slogan: "O gás que você pode confiar!",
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

  // Aparência dos produtos. PREÇOS: o oficial fica no Code.gs (tabela PRODUTOS);
  // o "preco" abaixo só é usado se a planilha estiver fora do ar.
  produtos: [
    { id: "gas",       nome: "Gás P13",               desc: "Botijão 13 kg (troca)",    preco: 128.00, emoji: "🔥", destaque: true,  aguas: 0 },
    { id: "agua",      nome: "Água 20L",              desc: "Galão 20 litros (troca)",  preco: 15.00,  emoji: "💧", destaque: true,  aguas: 1 },
    { id: "1gas1agua", nome: "Combo 1 Gás + 1 Água",  desc: "P13 + 1 galão 20L",        preco: 143.00, emoji: "⚡", destaque: false, aguas: 1 },
    { id: "1gas2agua", nome: "Combo 1 Gás + 2 Águas", desc: "P13 + 2 galões 20L",       preco: 158.00, emoji: "⚡", destaque: false, aguas: 2 }
  ],
  qtdMax: 20,

  pagamentos: ["PIX-CNPJ", "DINHEIRO", "CARTÃO DE DÉBITO", "CARTÃO DE CRÉDITO"],
  chavePix: "57311124000105",

  fidelidade: {
    ativo: true,
    meta: 10,
    premio: "1 Água 20L grátis",
    limiteGuardadas: 2
  }
};
