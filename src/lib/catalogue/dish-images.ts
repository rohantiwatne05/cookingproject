export type CatalogueDishPhoto = {
  alt: string;
  creator?: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  src: string;
};

export const catalogueDishImages: Record<string, CatalogueDishPhoto> = {
  "Kanda Poha": {
    src: "/menu/kanda-poha.jpg",
    alt: "Kanda poha topped with peanuts, grated coconut, and curry leaves.",
    creator: "Suresh Shinde",
    sourceUrl: "https://wordpress.org/photos/photo/336624c4a1/",
    license: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
  "Chicken Biryani": {
    src: "/menu/chicken-biryani.jpg",
    alt: "Chicken biryani with basmati rice, herbs, and lime.",
    sourceUrl: "https://images.unsplash.com/photo-1589302168068-964664d93dc0",
    license: "Unsplash License",
    licenseUrl: "https://unsplash.com/license",
  },
  "Bombay Sandwich": {
    src: "/menu/bombay-sandwich.jpg",
    alt: "Indian vegetable grilled sandwich topped with sev and chutney.",
    creator: "MyStockPhotos / Themeisle",
    sourceUrl: "https://www.flickr.com/photos/136375272@N05/33388821968",
    license: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
};

export const catalogueCategoryImages: Record<string, CatalogueDishPhoto> = {
  breakfast: catalogueDishImages["Kanda Poha"],
  lunch: catalogueDishImages["Chicken Biryani"],
  high_tea: catalogueDishImages["Bombay Sandwich"],
};
