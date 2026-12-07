// The village's whole script: every villager's conversation lines, their lines
// once the bells have rung again (happy), and the one cry they call out when
// the knight comes near after the finale (cheer). Content, kept apart from
// the staging that puts these people in the world (shell/main.ts): the look,
// the props, the positions, the things only a talk triggers (onTalk).
export const SCRIPTS: Record<
  string,
  { lines: string[]; happy?: string[]; cheer?: string }
> = {
  "MIRA THE BAKER": {
    lines: [
      "Bread's still warm, sir knight. Little else is, in Hollowmere.",
      "The bells of Blackspire stopped a year past. The sun went with them. It has been dusk ever since.",
      "The dead of the long night can't rest. Their skulls lie all over the valley, eyes still glowing. Fifteen of them.",
      "There's one grinning down from the old granary roof. The crates beside it make good steps.",
      "The Grand Stair climbs straight up the hill to the keep. Walk up the avenue from the square; the Pilgrim Gate stands at the foot of the stair.",
    ],
    happy: [
      "You did it, sir knight! The sun came up over the hill, and I wept right into the dough.",
      "There's a dawn loaf in the oven, the first in a year. Honey and oats. The whole square can smell it.",
      "Have you seen the fountain? Flowers round the rim, and a crystal of morning light over it. The children can't stop staring.",
      "Hollowmere will sing tonight. Come back for supper. You'll never pay for bread here again.",
    ],
    cheer: "Sir knight! The sun! Real sunlight on my doorstep!",
  },
  "OLD TAM": {
    lines: [
      "Nothing bites in the mere any more. Only the cold.",
      "Saw a skull grinning out on the drowned stones to the west. Hop from one to the next...",
      "...and mind the water. Black as ink, and deeper than it looks.",
    ],
    happy: [
      "Had a bite just now! First in a year. Lost him, mind. Doesn't matter one bit.",
      "The mere's gone from ink to silver. I can see the stones on the bottom again.",
      "I'll sit here and watch the sun climb. Then a real sundown, and a real night after. Imagine that.",
    ],
    cheer: "A bite! I had a bite! First in a year, sir knight!",
  },
  "BRAM THE DIGGER": {
    lines: [
      "Dig, dig. They don't stay buried, not since the bells stopped.",
      "There's a skull lying at the crypt door. Wasn't me. Take it. The dead won't mind... I think.",
      "The keep road starts behind me: up the bluff past the gibbet, then over the gorge bridge. Don't look in the cage. Or down.",
    ],
    happy: [
      "Quiet in the graveyard now. Proper quiet. Nobody climbing out, nobody grinning at me.",
      "Reckon I'll plant flowers on the graves instead of digging new ones. Makes a nice change.",
      "The dead are resting, thanks to you. So am I, for once. Off you go, hero.",
    ],
    cheer: "Quiet graves at last! Lovely, lovely quiet.",
  },
  "THE LAST WARDEN": {
    lines: [
      "Halt! ...No. Go on. There is no one left to keep out. I only stand at the top of these stairs out of habit.",
      "Lord Corvane sealed the keep and rang the bells until they cracked. Then, silence. Then the dusk.",
      "Gather all fifteen skulls and let their spirits go. Then the bells will ring, and perhaps the great doors will open for you.",
      "The stairs inside the side walls climb to the wall-walk. I have seen skulls grinning up there.",
    ],
    happy: [
      "Sir Aldric! The bells, the doors, the sun! All my years on these stairs and I never thought to see it.",
      "The great hall stands open. Lord Corvane waits on his throne within. Go and pay your respects.",
      "I may even take my helmet off. ...Tomorrow, perhaps. Habit, you understand.",
    ],
    cheer: "Sir Aldric! The bells! I heard the bells ring!",
  },
  "OSRIC THE STARGAZER": {
    lines: [
      "Ah! A visitor. Mind the circle, it nips. Osric, stargazer and student of the impossible, at your service. Do look round the tower; mind the cauldron.",
      "The bells did not simply stop, you know. Lord Corvane bound their voices into the skulls of the dead, so the night could never end. Free the souls, and you free the bells.",
      "I read the stars for skulls. One grins on the rim of the keep's well. Two sit high on the castle walls, where only a climber would look. And one sits on my own bridge. I have grown rather fond of it, but take it, take it.",
      "And the sea stones off the shore hold another. The little fish know. So does the shark. It has opinions about knights.",
      "There. A mending charm for the road. Come back when you are bruised; I always have a spare.",
    ],
    happy: [
      "Splendid, splendid! A sunrise! I had quite forgotten the sky could be that colour. I shall need new inks.",
      "Freed souls, freed bells and a fresh dawn. I have rewritten three chapters of my book already.",
      "I hung a little something over the fountain in the square: a crystal of morning light, with your fifteen souls round it.",
      "And a mending charm, as ever. Even heroes bruise.",
    ],
    cheer: "Splendid! Do go and look at the fountain, sir knight!",
  },
};

// what the villagers cry when a swing comes too close (the dawn table takes
// over once the bells have rung)
export const SWORD_OUCH = {
  "MIRA THE BAKER": "Mind that blade, sir knight! I've only the one apron.",
  "OLD TAM": "Steady on! You'll scare the fish. Not that there are any.",
  "BRAM THE DIGGER": "Oi! I dig the graves. I don't fill them!",
  "THE LAST WARDEN": "Ha! A good arm. Save it for the dark.",
  "LORD CORVANE": "Your blade passes through me. Habit, I suppose.",
};
export const SWORD_OUCH_DAWN = {
  "MIRA THE BAKER": "Mind that blade, sir knight! Today of all days!",
  "OLD TAM": "Steady on! The fish are back. Don't scare them off.",
  "BRAM THE DIGGER": "Oi! No more graves, remember? We're done with all that.",
  "THE LAST WARDEN": "Ha! Still a good arm. Rest it now, the dark is gone.",
};
