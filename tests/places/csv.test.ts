import { describe, expect, test } from "vite-plus/test"

import { csvRowsAsTheyArrive, parseCsv } from "spell/places/csv"

describe("parseCsv()", () => {
  test("plain rows, with or without a last line end", () => {
    expect(parseCsv("a,b\n1,2\n")).toEqual([
      ["a", "b"],
      ["1", "2"]
    ])
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"]
    ])
  })

  test("nothing at all is no rows", () => {
    expect(parseCsv("")).toEqual([])
    expect(parseCsv("\n\n")).toEqual([])
    expect(parseCsv("﻿")).toEqual([])
  })

  test("a comma, a line end and a doubled quote inside quotes are all just text", () => {
    expect(parseCsv('"a,b","two\nlines","say ""hi"""\n')).toEqual([["a,b", "two\nlines", 'say "hi"']])
  })

  test("CRLF, LF and a lone CR all end a line;  CRLF inside quotes stays", () => {
    expect(parseCsv('a\r\nb\nc\rd\r\n"e\r\nf"')).toEqual([["a"], ["b"], ["c"], ["d"], ["e\r\nf"]])
  })

  test("empty fields are kept, at the start, middle and end of a row", () => {
    expect(parseCsv(",b,\n,,")).toEqual([
      ["", "b", ""],
      ["", "", ""]
    ])
    expect(parseCsv('"",x')).toEqual([["", "x"]])
    expect(parseCsv("a,")).toEqual([["a", ""]])
  })

  test("a blank line is no row, wherever it is", () => {
    expect(parseCsv("a\n\nb\n\n")).toEqual([["a"], ["b"]])
  })

  test("the byte-order mark some programs write isn't part of the first column's name", () => {
    expect(parseCsv("﻿id,name\n")).toEqual([["id", "name"]])
    expect(parseCsv('﻿"id",name\n')).toEqual([["id", "name"]])
  })

  test("spaces around a field are the field's", () => {
    expect(parseCsv(" a , b ")).toEqual([[" a ", " b "]])
  })

  test("a quote inside an unquoted field is just a quote;  text after a closing quote stays, as spreadsheets read it", () => {
    expect(parseCsv('5" pan,x')).toEqual([['5" pan', "x"]])
    expect(parseCsv('"a"b,c')).toEqual([["ab", "c"]])
  })

  test("a quoted field that never closes THROWS, naming its row:  a file half saved isn't data", () => {
    expect(() => parseCsv('a\nb,"oops\nc')).toThrow(/row 2 never closes/)
    expect(() => parseCsv('"')).toThrow(SyntaxError)
  })

  test("a doubled quote at the very end isn't a close:  it still never closes", () => {
    expect(() => parseCsv('"a""')).toThrow(SyntaxError)
  })
})

describe("csvRowsAsTheyArrive()", () => {
  /** Each batch it reads from `pieces`. */
  async function batches(...pieces: string[]): Promise<string[][][]> {
    async function* texts() {
      yield* pieces
    }
    const read: string[][][] = []
    for await (const batch of csvRowsAsTheyArrive(texts())) read.push(batch)
    return read
  }

  test("each piece's whole lines are a batch;  a line cut in two waits for its end", async () => {
    expect(await batches("a,b\n1,", "2\n3,4\n5", ",6")).toEqual([
      [["a", "b"]],
      [
        ["1", "2"],
        ["3", "4"]
      ],
      [["5", "6"]]
    ])
  })

  test("a line end inside quotes isn't one:  the quoted field waits, however many pieces it takes", async () => {
    expect(await batches('a,"one\n', "two\n", 'three"\n', "b,c\n")).toEqual([[["a", "one\ntwo\nthree"]], [["b", "c"]]])
  })

  test("a doubled quote cut in two, a \\r\\n cut in two, a quote inside a plain field:  all read as parseCsv() reads them", async () => {
    const csv = 'id,say\r\nr-1,"Say ""hi"""\r\nr-2,5" pipe\r\nr-3,"x"\r\n'
    const whole = parseCsv(csv)
    for (let cut = 1; cut < csv.length; cut++) {
      expect((await batches(csv.slice(0, cut), csv.slice(cut))).flat()).toEqual(whole)
    }
  })

  test("blank lines are no rows, and a byte order mark is no part of the first field", async () => {
    expect((await batches("\uFEFFa\n", "\n\n", "b\n")).flat()).toEqual([["a"], ["b"]])
  })

  test("a quoted field that never closes throws at the end, naming the file's own line", async () => {
    await expect(batches("a\nb\n", 'c\n"d\n')).rejects.toThrow(/row 4 never closes/)
  })
})
