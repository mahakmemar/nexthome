export type LocalLandingPage = {
  slug: string;
  label: string;
  title: string;
  heading: string;
  description: string;
  city: string;
  intent: "give" | "sell" | "find";
  intro: string[];
  cta: string;
  examplesHeading: string;
  examples: { title: string; detail: string }[];
  localHeading: string;
  localIntro: string;
  tips: { title: string; text: string }[];
  pickupText: string;
  faqs: { question: string; answer: string }[];
  resources: { title: string; href: string; text: string }[];
  browseFurniture?: boolean;
};

export const LOCAL_GUIDES_REVIEWED = "2026-12-18";
export const localLandingPages: LocalLandingPage[] = [
  {
    slug: "give-away-vancouver",
    label: "Give away items in Vancouver",
    title: "Give Away Free Items in Vancouver | SwapCommunity",
    heading: "Give Away Free Items in Vancouver",
    description: "Find a new home for furniture, clothes, toys and household items in Vancouver. List unwanted items for free and arrange pickup times with SwapCommunity.",
    city: "Vancouver", intent: "give", cta: "List an item",
    intro: [
      "Have things at home you no longer need? Give them a second home by connecting with people in your local Vancouver community.",
      "Whether you are clearing a cupboard in Kitsilano or making space in a West End apartment, a clear listing and a pickup time agreed in advance can turn a useful extra into someone else’s next favourite."
    ],
    examplesHeading: "What can you give away?",
    examples: [
      { title: "Furniture and home decor", detail: "A side table, a mirror, or a lamp ready for another room." },
      { title: "Children’s toys and clothing", detail: "A toy kitchen or a clearly labelled bundle of one clothing size." },
      { title: "Kitchen equipment and books", detail: "A saucepan set, spare dishes, or a small collection of books." },
      { title: "Electronics and sports equipment", detail: "A working speaker or sports gear, with the model or size in the description." }
    ],
    localHeading: "Plan a straightforward Vancouver handoff",
    localIntro: "A neighbourhood name and a little preparation give the next person a much better idea of the pickup than ‘Vancouver’ alone.",
    tips: [
      { title: "Start with the neighbourhood", text: "Use an area such as Kitsilano, Mount Pleasant or the West End in your public pickup description. A person coming from another part of the city can then choose a realistic time." },
      { title: "Make each ad easy to understand", text: "Photograph the actual item and say what comes with it. For a bundle, list its contents. For unrelated items, create separate ads so each can have its own booking." },
      { title: "Choose times you can keep", text: "Offer pickup windows when you will be available. If you are moving out of an apartment, check your building’s handoff arrangements before choosing your last available date." }
    ],
    pickupText: "Post your item as free, set your preferred two-hour pickup windows, and let an interested person book an available time. You spend less time arranging the same details in separate message threads.",
    faqs: [
      { question: "Can I give away several things?", answer: "Yes. Use the posting flow for several items, then review and publish each ad. Each item has its own listing, and you can share pickup times or choose different times for different items." },
      { question: "What happens if someone misses a pickup?", answer: "If the booking expires or is cancelled and the item becomes available again, people on its waitlist can receive an availability alert in SwapCommunity and return to book a time." }
    ],
    resources: [{ title: "City of Vancouver: share, reuse and repair", href: "https://vancouver.ca/green-vancouver/share-reuse-and-repair.aspx", text: "The City also lists local reuse and repair options. Check each programme’s current item requirements before taking anything along." }]
  },
  {
    slug: "sell-used-items-vancouver",
    label: "Sell used items in Vancouver",
    title: "Sell Used Items in Vancouver | SwapCommunity",
    heading: "Sell Used Items in Vancouver",
    description: "Sell used bikes, electronics, homeware and more in Vancouver. Create a free listing, set your price and let local buyers book a pickup time.",
    city: "Vancouver", intent: "sell", cta: "List an item",
    intro: [
      "Give something you have enjoyed a new owner. List a used item, set your asking price, and arrange a local pickup around the times you choose.",
      "A useful Vancouver listing answers the questions a buyer would otherwise send in a message: what is included, where roughly is pickup, and when can they collect it?"
    ],
    examplesHeading: "Ideas for your next listing",
    examples: [
      { title: "Bikes and outdoor gear", detail: "Include the frame or equipment size, model and included accessories." },
      { title: "Electronics", detail: "Show the model number and say which chargers, cables or controllers are included." },
      { title: "Home and kitchen items", detail: "Photograph the full set so the buyer knows how many pieces they are getting." },
      { title: "Hobby and exercise equipment", detail: "Add dimensions and explain whether the item comes apart for transport." }
    ],
    localHeading: "Help a Vancouver buyer decide before travelling",
    localIntro: "A few specific details make local selling easier, especially when the buyer is planning a trip across the city rather than a delivery.",
    tips: [
      { title: "Pair the asking price with useful details", text: "Enter your asking price in CAD. For a bike or electronic device, add the make, model and included accessories so the buyer can compare like with like." },
      { title: "Say which part of Vancouver", text: "A pickup in the West End is a different trip from one in East Vancouver. Use a clear neighbourhood description, and let buyers choose a window that gives them time to get there." },
      { title: "Make the handoff practical", text: "For an appliance or exercise machine, include its measurements and whether it fits into a car. Agree any payment details with the buyer before the handoff; the pickup booking itself is not a payment." }
    ],
    pickupText: "Create your listing with the asking price and photos, then offer two-hour pickup windows that suit your day. A buyer chooses one of those windows, so the collection time is settled before they set off.",
    faqs: [
      { question: "Does booking a pickup pay for the item?", answer: "No. A pickup booking arranges collection. The seller and buyer still need to agree the payment details for a priced item." },
      { question: "Can I give an item away instead?", answer: "Yes. Set the item’s price to free when creating or editing the listing. If your priority is passing it on, our Vancouver giveaway guide has a checklist for a simple handoff." }
    ],
    resources: [{ title: "City of Vancouver: repair and reuse options", href: "https://vancouver.ca/green-vancouver/share-reuse-and-repair.aspx", text: "If you would prefer to repair or donate an item, the City’s reuse directory is another starting point." }]
  },
  {
    slug: "free-stuff-north-vancouver",
    label: "Free stuff in North Vancouver",
    title: "Free Stuff in North Vancouver | SwapCommunity",
    heading: "Find Free Stuff in North Vancouver",
    description: "Find out how to give away and pick up free items in North Vancouver. Check the neighbourhood, book a pickup time and join a booked item’s waitlist.",
    city: "North Vancouver", intent: "find", cta: "List an item",
    intro: [
      "Looking for a useful local find without the price tag? Look for free listings, read the pickup details, and book a time you can make.",
      "The best free find is one you can actually collect. Before booking, check the item’s size and pickup neighbourhood, especially if your trip includes the SeaBus or a bus connection."
    ],
    examplesHeading: "Free items to look for",
    examples: [
      { title: "Books and small homeware", detail: "Check the bundle’s contents and whether you will need a bag or box." },
      { title: "Plant pots and gardening extras", detail: "Ask for measurements so you know how much room to bring." },
      { title: "Toys and children’s clothing", detail: "Look for the age range, clothing size and what is included." },
      { title: "Shelves and occasional furniture", detail: "Measure first and arrange suitable transport before reserving pickup." }
    ],
    localHeading: "Make your North Shore pickup trip count",
    localIntro: "Check the actual neighbourhood on the ad, rather than relying only on ‘North Vancouver’. A pickup near Lower Lonsdale may need a different travel plan from one near Lynn Valley.",
    tips: [
      { title: "Check the free price on the ad", text: "The examples here are ideas, not a promise of current availability. Browse the ads and check that the item you want is marked free, along with its contents and pickup details." },
      { title: "Plan the trip before you book", text: "Lonsdale Quay connects with Waterfront by SeaBus. If you are using transit, check current journey information and the item’s size before choosing a pickup window." },
      { title: "Use the waitlist for a booked item", text: "If someone else has already booked the item, join its availability notification list. You can hear if it becomes available again instead of repeatedly asking the owner for an update." }
    ],
    pickupText: "Choose one of the seller’s available two-hour pickup windows, book it, and show up on time. If you are also making space at home, you can create your own free listing and offer times that work for you.",
    faqs: [
      { question: "Are all ads on SwapCommunity free items?", answer: "No. People can sell items as well as give them away. Check the price on each ad; this guide focuses on finding and sharing items offered for free." },
      { question: "Does joining the waitlist reserve an item?", answer: "No. It signs you up for an alert if a booked item becomes available again. You still need to return to the ad and book an available pickup time." }
    ],
    resources: [{ title: "TransLink: Lonsdale Quay station and connections", href: "https://www.translink.ca/schedules-and-maps/station/lonsdale-quay/schedule", text: "Check current SeaBus and connecting service information when planning a pickup journey." }]
  },
  {
    slug: "give-away-furniture-vancouver",
    label: "Give away furniture in Vancouver",
    title: "Give Away Furniture in Vancouver | SwapCommunity",
    heading: "Give Away Furniture in Vancouver",
    description: "Give a sofa, table, bookshelf or other furniture a new home in Vancouver. Add measurements, set pickup windows and let someone book a convenient time.",
    city: "Vancouver", intent: "give", cta: "List an item", browseFurniture: true,
    intro: [
      "A table that no longer fits your room could be just right for someone else’s. Give away useful furniture locally and set pickup times around your own schedule.",
      "Furniture takes more planning than a small bag of household items. Measurements, access details and a realistic collection window help the next owner arrive prepared."
    ],
    examplesHeading: "Furniture that could find a new home",
    examples: [
      { title: "Tables and chairs", detail: "Include the tabletop dimensions, seat count and whether legs detach." },
      { title: "Sofas and armchairs", detail: "Show the full item and provide width, depth and height." },
      { title: "Bookshelves and storage", detail: "Photograph the shelves or drawers and list the assembled size." },
      { title: "Bed frames and desks", detail: "Say which parts are included and whether the item will be disassembled." }
    ],
    localHeading: "A furniture pickup checklist for Vancouver homes",
    localIntro: "For an apartment or condo handoff, checking the route out of the home is as useful as measuring the furniture itself.",
    tips: [
      { title: "Measure more than the item", text: "Record the furniture’s dimensions and check doorways, turns and elevator space along its route. Put the item measurements in the ad so the next owner can also check their vehicle and home." },
      { title: "Arrange your building’s pickup window", text: "If your building has elevator bookings or move-out arrangements, confirm them before offering times. Say whether the furniture will be ready to carry or will need to be taken apart." },
      { title: "Explain the collection plan", text: "Let the person collecting know whether they should bring another person, tools or a larger vehicle. Keep the item ready for the booked window so both sides can finish the handoff without extra waiting." }
    ],
    pickupText: "Set the furniture’s price to free and offer two-hour windows when collection is practical. A booking settles the time; the photos and measurements help the next owner plan the space and transport.",
    faqs: [
      { question: "Is collection or delivery included?", answer: "SwapCommunity helps people arrange a pickup with each other; it is not a furniture collection or delivery service. Explain the carrying, assembly and transport arrangements in your listing." },
      { question: "What if my furniture is already booked?", answer: "Other interested people can join the item’s waitlist. If the booking is cancelled or expires and the furniture becomes available again, they can receive an alert and return to book." }
    ],
    resources: [{ title: "City of Vancouver: reuse and repair resources", href: "https://vancouver.ca/green-vancouver/share-reuse-and-repair.aspx", text: "For alternatives to a person-to-person handoff, consult the City’s reuse resources and check an organisation’s furniture acceptance before arranging a donation." }]
  },
  {
    slug: "sell-furniture-vancouver",
    label: "Sell used furniture in Vancouver",
    title: "Sell Used Furniture in Vancouver | SwapCommunity",
    heading: "Sell Used Furniture in Vancouver",
    description: "Sell used furniture locally in Vancouver. Show the size, style and included pieces, set your asking price and arrange collection with preset pickup times.",
    city: "Vancouver", intent: "sell", cta: "List an item", browseFurniture: true,
    intro: [
      "Help a local buyer picture your furniture in their own home. A useful listing combines clear photos, measurements and an asking price with pickup times you can offer.",
      "For someone furnishing a Vancouver apartment, knowing whether a sofa fits through the entrance can matter as much as its colour. Answer those practical questions in the ad before a buyer plans the trip."
    ],
    examplesHeading: "What to show in a furniture listing",
    examples: [
      { title: "Dining sets", detail: "State the table size, number of chairs and whether the price is for the full set." },
      { title: "Sofas and lounge chairs", detail: "Include front, side and fabric photos, plus the overall dimensions." },
      { title: "Desks and office chairs", detail: "Show the work surface, storage and adjustable features." },
      { title: "Dressers and cabinets", detail: "Show the finish, inside storage and any removable components." }
    ],
    localHeading: "Turn interest into a prepared furniture pickup",
    localIntro: "Help the buyer work out fit, value and transport before choosing a collection window.",
    tips: [
      { title: "Be precise about the asking price", text: "List the amount in CAD and identify what it covers: one chair, a pair, or a complete set. Add the brand, materials and age if you know them so the buyer can make an informed comparison." },
      { title: "Show how it fits into a home", text: "Give width, depth and height rather than only ‘small’ or ‘large’. For a buyer moving furniture into a condo or walk-up, measurements and detachable legs make planning much easier." },
      { title: "Keep payment and collection clear", text: "Agree payment details with the buyer and explain whether the furniture will be assembled at collection. Offer pickup times that allow for any building arrangements and the handoff itself." }
    ],
    pickupText: "Once your asking price and item details are ready, set your preferred two-hour pickup windows. The buyer books one of them. You have a collection time to plan around rather than an open-ended promise to come by.",
    faqs: [
      { question: "Does a pickup booking mean the buyer has paid?", answer: "No. Booking is for the collection time. Agree the payment details separately for a priced furniture item." },
      { question: "Can I relist a piece as free furniture?", answer: "If it is available and you decide to give it away, update its price to free. Keep the dimensions and pickup details so the next owner can still plan a suitable collection." }
    ],
    resources: [{ title: "City of Vancouver: options for keeping items in use", href: "https://vancouver.ca/green-vancouver/share-reuse-and-repair.aspx", text: "If your plans change, explore the City’s reuse and repair resources as another route to a new home for useful items." }]
  },
  {
    slug: "give-away-west-vancouver",
    label: "Give away items in West Vancouver",
    title: "Give Away Free Items in West Vancouver | SwapCommunity",
    heading: "Give Away Items in West Vancouver",
    description: "Give away household items, gardening extras and more in West Vancouver. Create a free listing, choose pickup windows and make local handoffs easier.",
    city: "West Vancouver", intent: "give", cta: "List an item",
    intro: [
      "Make space at home and pass something useful to another local person. List an item for free and choose collection times that fit your day.",
      "For a handoff in Ambleside, Dundarave or Horseshoe Bay, a clear pickup neighbourhood helps people plan the right trip. Combine that with an agreed time so neither side needs to keep checking messages."
    ],
    examplesHeading: "Useful things to pass on locally",
    examples: [
      { title: "Garden and patio extras", detail: "Pots, hand tools or a patio chair, with dimensions where helpful." },
      { title: "Kitchenware and home decor", detail: "A serving set, mirror or lamp with a photo of all included pieces." },
      { title: "Sports and hobby equipment", detail: "Include the size, model and accessories someone would need." },
      { title: "Books and family items", detail: "Describe the collection or bundle so the next person knows what to bring home." }
    ],
    localHeading: "Make the pickup location useful, not just local",
    localIntro: "A neighbourhood-level description helps someone decide whether the collection works for their route before they reserve a time.",
    tips: [
      { title: "Name your part of West Vancouver", text: "Use the actual neighbourhood rather than only ‘West Van’. A person collecting in Horseshoe Bay needs to plan a different trip from someone collecting near Ambleside." },
      { title: "Match the item to the journey", text: "For a set of garden pots or sports equipment, add approximate size and quantity. The next owner can then choose a suitable bag, car or larger vehicle before booking." },
      { title: "Offer a window you will be home for", text: "Choose pickup windows when the item is ready and you are available. Give the booked person the collection details they need so they can arrive prepared and on time." }
    ],
    pickupText: "Post the item as free, choose your two-hour pickup windows, and let an interested person book a time. If the item is booked, other people can join its waitlist for an alert if it becomes available again.",
    faqs: [
      { question: "Do I need to arrange a long message conversation?", answer: "You can put the item details in the listing and offer pickup times in advance. The next person chooses a time; messages are still available for any specific collection questions." },
      { question: "Is there another local donation option?", answer: "The District lists a Seniors’ Activity Centre gift shop that accepts selected pre-loved items. Check its current donation guidance before taking items there, especially furniture." }
    ],
    resources: [{ title: "District of West Vancouver: Seniors’ Activity Centre gift shop", href: "https://www.westvancouver.ca/parks-recreation/facilities/seniors-activity-centre-gift-shop", text: "Read the current donation information and item categories before planning a drop-off." }]
  }
];

export function localLandingPage(slug: string) {
  const page = localLandingPages.find(page => page.slug === slug);
  if (!page) throw new Error(`Unknown local landing page: ${slug}`);
  return page;
}
