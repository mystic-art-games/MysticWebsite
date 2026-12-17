// Existing games and effect registries use the original English titles.
const originalTitles = new Map(
  [
    [
      "Living Seed Archive",
      "Bramble Briar"
    ],
    [
      "Courtyard of the First Sowing",
      "Dreamwell Courtyard"
    ],
    [
      "Mobile Tree Nursery",
      "Equatorial Forests"
    ],
    [
      "Fast-Growing Ivy Cultivation",
      "Expansive Ivy"
    ],
    [
      "Mycelium Inoculation Station",
      "Hypervine"
    ],
    [
      "Living Barrier",
      "Moss Bastion"
    ],
    [
      "Dawn Gardener",
      "Orchard Warden"
    ],
    [
      "Biodiversity Researchers",
      "Terrace Keepers"
    ],
    [
      "Controlled Decomposition",
      "Compost Front"
    ],
    [
      "Biomass Composting",
      "Fertile Rain"
    ],
    [
      "Microbial Seeding",
      "Fertilization"
    ],
    [
      "The Great Sowing",
      "Land Gift"
    ],
    [
      "Establishing a Green Corridor",
      "Landshift"
    ],
    [
      "Directed Growth",
      "Lilac Overgrowth"
    ],
    [
      "Field Research",
      "Natural Habitat"
    ],
    [
      "Genetic Material Recovery",
      "Regrow"
    ],
    [
      "Seed Selection",
      "Verdant Vineroots"
    ]
  ]
);

export const cardRuleTitle = title => originalTitles.get(title) ?? title;
