from datetime import UTC, datetime

from .catalog import Category, Image, Product, Variant

SAGE = Image(src="/demo/sage.webp", alt="Sage green cotton kurta with tonal embroidery")
SAGE_DETAIL = Image(src="/demo/sage-detail.webp", alt="Close-up of the sage kurta neckline embroidery")
LINEN = Image(src="/demo/linen.webp", alt="Ivory linen shirt with a relaxed collar")
ROSE = Image(src="/demo/rose.webp", alt="Dusty rose block print kurta and dupatta")
CHARCOAL = Image(src="/demo/charcoal.webp", alt="Charcoal cotton overshirt with buttons")

CATEGORIES = [
    Category(
        slug="women", label="Women's Wear", image=SAGE,
        description="Everyday kurtas, coordinated sets and easy layers.", sort_order=1,
    ),
    Category(
        slug="men", label="Men's Wear", image=LINEN,
        description="Relaxed shirts and layers for everyday dressing.", sort_order=2,
    ),
]


def variants(prefix: str, color: str, sizes: tuple[str, ...]) -> list[Variant]:
    return [
        Variant(sku=f"{prefix}-{size}", size=size, color=color, stock=0 if index == 3 else 5)
        for index, size in enumerate(sizes)
    ]


PRODUCTS = [
    Product(
        slug="sage-cotton-kurta-set", name="Sage Cotton Kurta Set", category_slug="women",
        description="A straight-cut kurta with tonal embroidery, paired with tapered trousers.",
        fabric="Cotton", care="Gentle cold wash. Line dry in shade.", featured=True,
        price_minor=189_900, images=[SAGE, SAGE_DETAIL],
        variants=variants("DEMO-SAGE", "Sage", ("S", "M", "L", "XL")),
        published_at=datetime(2026, 11, 4, tzinfo=UTC),
    ),
    Product(
        slug="ivory-linen-shirt", name="Ivory Linen Shirt", category_slug="men",
        description="A relaxed linen shirt with a soft collar and a natural woven texture.",
        fabric="Linen", care="Gentle cold wash. Hang to dry.", featured=True,
        price_minor=149_900, images=[LINEN],
        variants=variants("DEMO-LINEN", "Ivory", ("S", "M", "L", "XL")),
        published_at=datetime(2026, 11, 3, tzinfo=UTC),
    ),
    Product(
        slug="rose-block-print-kurta", name="Rose Block Print Kurta", category_slug="women",
        description="Dusty rose cotton with a soft floral print and a coordinated dupatta.",
        fabric="Cotton", care="Wash separately in cold water.", featured=True,
        price_minor=169_900, images=[ROSE],
        variants=variants("DEMO-ROSE", "Dusty rose", ("S", "M", "L", "XL")),
        published_at=datetime(2026, 11, 2, tzinfo=UTC),
    ),
    Product(
        slug="charcoal-cotton-overshirt", name="Charcoal Cotton Overshirt", category_slug="men",
        description="A textured cotton layer with a button front and an easy, straight fit.",
        fabric="Cotton", care="Cold machine wash on a gentle cycle.", featured=True,
        price_minor=159_900, images=[CHARCOAL],
        variants=variants("DEMO-CHARCOAL", "Charcoal", ("M", "L", "XL", "XXL")),
        published_at=datetime(2026, 11, 1, tzinfo=UTC),
    ),
]
