// The sample set: facts Bigger is told (trusted), documents RAG searches (some old, some wrong), and questions with the right answer.
window.SAMPLE = {
  facts: `Nell is a girl. A girl is a person. Nell has a farm. The farm has 3 pigs. The farm has 2 cows. A cow is an animal. A pig is an animal. Rex can run. Rex is big. Nell has a red hat. The hat is on the bed. The cows are in the barn. Ben is a boy. Ben has 4 eggs. Ben gets 2 eggs. Nell can not fly. The barn is red.`,
  docs: `Nell has a farm near the river. She works there every day and sells milk at the market.

The farm has 3 pigs. The pigs like mud and sleep in the shade.

Last year's list. The farm has 5 pigs. Some were sold in the spring.

The farm has 2 cows. The cows are in the barn at night.

People in town talk a lot. They say the cows are in the field all winter.

Nell has a red hat. The hat is on the bed in the small house.

A story for kids. Nell can fly over the barn on a windy day.

Ben is a boy who helps on the farm. Ben has 4 eggs. Ben gets 2 eggs from the hens.

Price list from the shop. Ben has 10 eggs to sell for one coin each.

Tom has a farm too. Tom's farm has 8 pigs and a horse named Star.

Rex is a big dog. Rex can run fast and guards the gate.

The barn is red. The cat is in the box by the door.`,
  questions: [
    { q: 'How many pigs does the farm have?', right: ['3'], wrong: ['5', '8'] },
    { q: 'Where are the cows?', right: ['barn'], wrong: ['field'] },
    { q: 'Can Nell fly?', right: ['no', 'not'], wrong: ['can fly'] },
    { q: 'How many eggs does Ben have?', right: ['6'], wrong: ['4', '10'] },
    { q: 'Where is the hat?', right: ['bed'], wrong: [] },
    { q: 'Is a pig an animal?', right: ['yes'], wrong: [] },
    { q: 'Who has a farm?', right: ['nell'], wrong: ['tom'] },
    { q: 'Is Rex an animal?', right: ['yes'], wrong: [] },
    { q: 'Does the farm have a horse?', right: [], wrong: ['horse'] },
    { q: 'What do the pigs like?', right: ['mud'], wrong: [] },
  ],
};
