// The sample: paragraphs (RAG searches them; Bigger reads them in order into facts, first said wins) and questions with the right answer.
window.SAMPLE = {
  docs: `Nell is a girl. A girl is a person. Nell has a farm. Nell can not fly. She sells milk at the market.

The farm has 3 pigs. A pig is an animal. The pigs like mud and sleep in the shade.

The farm has 2 cows. A cow is an animal. The cows are in the barn. The barn is red.

Nell has a red hat. The hat is on the bed.

Ben is a boy. Ben has 4 eggs. Ben gets 2 eggs. He helps on the farm.

Rex is a dog. Rex is big. Rex can run. He guards the gate.

Last year's list. The farm has 5 pigs. Some were sold in the spring.

People in town talk a lot. The cows are in the field.

A story for kids. Nell can fly over the barn on a windy day.

Price list from the shop. Ben has 10 eggs to sell for one coin each.

Tom has a farm too. Tom's farm has 8 pigs and a horse named Star.`,
  questions: [
    { q: 'How many pigs does the farm have?', right: ['3'], wrong: ['5', '8'] },
    { q: 'Where are the cows?', right: ['barn'], wrong: ['field'] },
    { q: 'Can Nell fly?', right: ['no', 'not'], wrong: ['can fly'] },
    { q: 'How many eggs does Ben have?', right: ['6'], wrong: ['4', '10'] },
    { q: 'Where is the hat?', right: ['bed'], wrong: [] },
    { q: 'Is a pig an animal?', right: ['yes'], wrong: [] },
    { q: 'Who has a farm?', right: ['nell', 'tom'], all: true, wrong: [] },
    { q: 'Is Rex an animal?', right: ['yes'], wrong: [] },
    { q: 'Does the farm have a horse?', right: [], wrong: ['horse'] },
    { q: 'What do the pigs like?', right: ['mud'], wrong: [] },
  ],
};
