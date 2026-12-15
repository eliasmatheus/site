// Horizon: the journey opens at a ringed planet and a wormhole, then a black hole. A homage in style to the film about the
// wormhole and the farm: no names, ships, score or images from it.
export const horizon = {
  label:
    'Space, drawn live: a ringed planet against the light, a wormhole with another galaxy inside it, then a black hole with a bright disk of gas.',
  hint: 'Scroll',
  beats: [
    {
      kicker: 'Far from home · keep scrolling',
      title: 'The long version starts far from here.',
    },
    {
      kicker: 'Elias Matheus · Software engineer',
      title: 'Meet Elias.',
      text: 'Engineer turned software engineer. I like to see how things work, from a footing in the soil to a black hole.',
    },
    // The passage (src/scenes/passage): only these words, on its clock.
    { title: 'Every story has a point of no return.' },
    { title: 'Past this line, there is only forward.' },
  ],
  eject: 'Eject',
  noWebgl: 'This browser cannot draw this part of space. The story goes on below.',
} as const;
