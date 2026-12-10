# Data Explorer

Any place's collections as tables you can sort, search and page through, a record open in full beside them.

```spell
Posts Screen is a data explorer page
	to draw it
		<data-explorer collections={every collection in jsonplaceholder} page={it} />
```

That's a whole page.
Its tabs, columns and links come from the place's API file, so nobody lists them by hand.

Its site lists the page, and the side bar a row opens:

```spell
posts site is a site
	it has a Posts Screen at "/posts/:collection?{?order,searches}", named "Posts"
	it has a record sidebar
```

- The address keeps the open collection, the sort and the searches:  a copied address opens the same view.
- The record open is in its hash, `#record/post/2`, so a reload reopens it.
- To use it, import it first in the project file:  `{ "path": "@spell/library/data-explorer", "active": true }`.
- The Public Servers example has one, its Data Explorer tab (`@spell/examples/PublicServers`, `DataExplorer.spell`).
  - There it's drawn inside the example's one page, so its collection, sort and searches aren't in the address.

## What you see

- **Tabs:** the collections you have open, each with a ✕, and a dropdown of every collection at the right end.
  The open tabs are remembered.
- **Table:** every record of the open collection, read a page at a time as you scroll.
  Click a heading to sort;  type in a box under the headings to search.
  - Every table starts newest first by its creation date (`created at, newest first`).
  - A search the server can do goes to the server;  the rest match on the page, their box drawn dashed.
- **Columns:** the button at the right end of the tab row:  a checkbox per property.
  Every property shows until you hide it;  what you hide is kept per collection, on this device.
- **Side bar:** a row's click opens its record:  its main properties, then the whole record folded.
- **Links:** a property the API file declares as a link shows its id as a link, reading nothing.
  - The API file's line:  `its "post" is a post, loaded by post id`.
  - Hover:  a card of the linked record's main properties, read then.
  - Click:  its collection's tab, the record in the side bar.
  - A link to details kept inside the record has no collection to read it from:  plain text, with no card and no click.
  - A linked record the API doesn't give (it answers 404):  its card says so.
  - A link whose own read fails draws an empty cell, as for a record with none.

## How it reads a place

The explorer asks Spell, as it runs, what the API file declares;  it holds no list of collections or columns.

| It says | What Spell gives it |
| --- | --- |
| `every collection in jsonplaceholder` | each collection the place offers:  its name, its type, its properties |
| `every property in the collection` | every property, hidden ones too, each with its kept `visible` (the Columns popup) |
| `every visible property in the collection` | the properties not hidden (the table's columns) |
| `the row's (prop) property` | a cell's value, read by a property name held in a variable |
| `its kind`, `its link`, `its filterable` ... | what a property is, where it links, what the server can do with it |

- A record's main properties are the first 6 the server finds it by, that name it, are a choice or are a date,
  in its type's order (`main-properties.spell`).
- Collections from more than one place:  make the list yourself, one place's after another's,
  and hand it to `collections`, as the Public Servers example does.

## The files

| File | What it is |
| --- | --- |
| `data-explorer.spell` | `<data-explorer>`:  the tabs over the open collection's table, and `data explorer page`, what the address keeps |
| `data-tabs.spell` | `<data-tabs>`:  the tab bar and its dropdown of every collection |
| `data-table.spell` | `<data-table>`:  one collection as a table, a column per visible property |
| `data-columns.spell` | `<data-columns>`:  the Columns button and popup, and the preference per collection it sets |
| `data-sidebar.spell` | `<data-sidebar>`:  one record in full, and `record sidebar`, the site's side bar that draws it |
| `data-link.spell` | `<data-link>`:  a linked record in a cell, its hover card and its click |
| `main-properties.spell` | the one rule for a record's main properties, used by the side bar and the hover card |

## The edges

- It only reads:  no editing, adding or deleting.
- It needs a site:  a row's click opens the site's record side bar, so a program with no site can't open one.
- A reference whose kind changes row by row (an entity kind plus an entity id) stays plain text.
- A sort the server can't do sorts only the rows read so far, so the order shifts as you scroll.
- A search the server can't do still reads every record before the table draws.
- A page whose collections come from a list it makes waits for the whole list before it draws anything.
