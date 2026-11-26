const imageUrl = (e, t = 900) =>
  `https://images.unsplash.com/${e}?auto=format&fit=crop&w=${t}&q=80`;
const GALLERY_IMAGES = [
  {
    id: 1,
    src: imageUrl("photo-1626224583764-f87db24ac4ea"),
    title: "Pista de cristal panor\xE1mica",
    span: "md:col-span-2 md:row-span-2",
  },
  {
    id: 2,
    src: imageUrl("photo-1622163642998-1ea32b0bbc67"),
    title: "Iluminaci\xF3n LED nocturna",
    span: "",
  },
  {
    id: 3,
    src: imageUrl("photo-1554068865-24cecd4e34b8"),
    title: "C\xE9sped sint\xE9tico",
    span: "",
  },
  {
    id: 4,
    src: imageUrl("photo-1599474924187-334a4ae5bd3c"),
    title: "Zona de descanso y tercer tiempo",
    span: "md:row-span-2",
  },
  {
    id: 5,
    src: imageUrl("photo-1571902943202-507ec2618e8f"),
    title: "Vestuarios con lockers",
    span: "md:col-span-2",
  },
  {
    id: 6,
    src: imageUrl("photo-1612872087720-bb876e2e67d1"),
    title: "Instalaciones del club",
    span: "",
  },
];
export { imageUrl, GALLERY_IMAGES };
