/**
 * The `places` rule module's Spanish:  the same classes as `places.en.ts`, in the same order.
 * - Each word through the glossary, `languages/es/GLOSSARY.md`.
 * - What agrees with its noun takes every form (`ninguno`, `ninguna`), and the agreement warning says which it should be.
 */
import type { P } from "spell/parser/parser"
import { Negatable, Synonyms, Wording } from "spell/parser/spell/rules/expressions"
import { SpellParser } from "spell/parser/spell/SpellParser"
import { InOneGo } from "./InOneGo"
import { CancelAction } from "./CancelAction"
import { DiscardDraft } from "./DiscardDraft"
import { AccountIncluded } from "./AccountIncluded"
import { CheckedAt } from "./CheckedAt"
import { KeptOnDevice } from "./KeptOnDevice"
import { CheckedEvery } from "./CheckedEvery"
import { HeldFor } from "./HeldFor"
import { FreshFor } from "./FreshFor"
import { AnnouncesChanges } from "./AnnouncesChanges"
import { CollectionAt } from "./CollectionAt"
import { OneThingAt } from "./OneThingAt"
import { CreatePlace } from "./CreatePlace"
import { StoredOnThisDevice } from "./StoredOnThisDevice"
import { StoredInMemory } from "./StoredInMemory"
import { DraftOf } from "./DraftOf"
import { FieldCalled } from "./FieldCalled"
import { FirstFewWhere } from "./FirstFewWhere"
import { HelpfulWord } from "./HelpfulWord"
import { IdColumn } from "./IdColumn"
import { KeyGoesInAddress, OLD_KEY_GOES_IN_ADDRESS } from "./KeyGoesInAddress"
import { KeyGoesInHeader, OLD_KEY_GOES_IN_HEADER } from "./KeyGoesInHeader"
import { KeyIfSet, OLD_KEY_IF_SET } from "./KeyIfSet"
import { KeyIsSecret, OLD_KEY_IS_SECRET } from "./KeyIsSecret"
import { TokenFrom, OLD_TOKEN_FROM } from "./TokenFrom"
import { TokenRenewedAt } from "./TokenRenewedAt"
import { DataIsPrivate } from "./DataIsPrivate"
import { KeyWritten } from "./KeyWritten"
import { ListsUnder } from "./ListsUnder"
import { LoadThings } from "./LoadThings"
import { NumberOfThingsWhere } from "./NumberOfThingsWhere"
import { OperationAt } from "./OperationAt"
import { OperationInput } from "./OperationInput"
import { PictureAt } from "./PictureAt"
import { ProjectedFields } from "./ProjectedFields"
import { ProjectedInto } from "./ProjectedInto"
import { ProjectedOnlyWhere } from "./ProjectedOnlyWhere"
import { ProjectionOf } from "./ProjectionOf"
import { MostRowsEach } from "./MostRowsEach"
import { RowsAllowedEach } from "./RowsAllowedEach"
import { ConfirmedJoin } from "./ConfirmedJoin"
import { RowsOnlyFrom } from "./RowsOnlyFrom"
import { SignUpsFrom } from "./SignUpsFrom"
import { CurrentPerson, PeopleHere, SignInMenu, TheirField } from "./PeopleWords"
import { TheyAre } from "./TheyAre"
import { WhereField } from "./WhereField"
import {
  IfThatFails,
  IfThatFailsSay,
  IfThereAreNone,
  ShowItAllIn,
  ShowThemAll,
  ShowThemAtATime,
  ShowThemIn,
  ShowThemPaged,
  WhileWaiting,
  WhileWaitingSay
} from "./ReadRider"
import { ReloadThings } from "./ReloadThings"
import { PickFileFor } from "./PickFileFor"
import { SaveDraft } from "./SaveDraft"
import { KeepsNoTimes } from "./KeepsNoTimes"
import { EnabledOperations, OPERATION_MEANINGS } from "./EnabledOperations"
import { OperationName } from "./OperationName"
import { OperationNames } from "./OperationNames"
import { TypeVerified } from "./TypeVerified"
import { SavedInPlace } from "./SavedInPlace"
import { SavedInTheCloud } from "./SavedInTheCloud"
import { SearchedFields } from "./SearchedFields"
import { SearchesWith } from "./SearchesWith"
import { SearchesEverything } from "./SearchesEverything"
import { RequestsASecond } from "./RequestsASecond"
import { EveryThingMatching } from "./EveryThingMatching"
import { SearchedAt } from "./SearchedAt"
import { CollectionSearchedWith } from "./CollectionSearchedWith"
import { AskedBy } from "./AskedBy"
import { ReadOnStartup } from "./ReadOnStartup"
import { TypeLoadedFrom } from "./TypeLoadedFrom"
import { ManyLoadedFrom } from "./ManyLoadedFrom"
import { ListLoadedFrom } from "./ListLoadedFrom"
import { ThereAreThings } from "./ThereAreThings"
import { AnyServerCallFails } from "./AnyServerCallFails"
import { ErrorIs } from "./ErrorIs"
import { Nevermind, PassTheError } from "./FailureWords"
import { ThingById } from "./ThingById"
import { CallTheServer, WrapperAction } from "./WrapperAction"
import { ThingWithId } from "./ThingWithId"
import { ThingsWithIds } from "./ThingsWithIds"
import { TotalOf } from "./TotalOf"
import { PlaceTotal } from "./PlaceTotal"
import { TheDeployment } from "./TheDeployment"
import { EveryCollectionIn } from "./EveryCollectionIn"
import { EveryPropertyWhere } from "./EveryPropertyWhere"
import { FirstFewThingsIn } from "./FirstFewThingsIn"
import { EveryThingIn } from "./EveryThingIn"
import { AsItComes } from "./AsItComes"
import { AskModel } from "./AskModel"
import { ModelUsed } from "./ModelUsed"
import { RepliesAt } from "./RepliesAt"
import { RepliesAtMost } from "./RepliesAtMost"
import { TryAgain } from "./TryAgain"
import { VersionsIn } from "./VersionsIn"
import { NextPageIn } from "./NextPageIn"
import { NextPageInLink } from "./NextPageInLink"
import { NextPageByOffset } from "./NextPageByOffset"
import { NextPageByNumber } from "./NextPageByNumber"
import { NextPageByLastId } from "./NextPageByLastId"
import { FiltersBy } from "./FiltersBy"
import { FiltersByAnyField } from "./FiltersByAnyField"
import { SortsBy } from "./SortsBy"
import { NamedSort, NamedSortField, NamedSorts } from "./NamedSorts"
import { SortsWith } from "./SortsWith"
import { SortDirection, SortsByAnyField } from "./SortsByAnyField"
import { GivesFieldsNamedIn } from "./GivesFieldsNamedIn"
import { GivesManyAtOnce } from "./GivesManyAtOnce"
import { IsReadOnly } from "./IsReadOnly"
import { SavedFirst } from "./SavedFirst"
import { NeverChanges } from "./NeverChanges"
import { ReadWait } from "./ReadWait"
import { RowsIn } from "./RowsIn"
import { ListsGiveOnly } from "./ListsGiveOnly"
import { PageSizeIs } from "./PageSizeIs"
import { WritesLike } from "./WritesLike"

/** The Spanish of the `places` rule module. */
export const placesEs = new SpellParser({ module: "places" })

const A = "(un|una)"

/** Un servidor web para las pruebas, para las líneas de un tipo sobre lo que deja hacer (`EnabledOperations`, epic `data` P49). */
function addNetboxEs(scope: P.Scope) {
  scope.compile('netbox es un servidor web en "https://demo.netbox.dev"', "block")
}
const THE = "(el|la|los|las)"

/** `hay menos de 2 recetas donde ...`, `no hay recetas`:  see `ThereAreThings`. */
const THERE_ARE =
  "(none:no)? hay {compare:there_are_how_many}? (one:un|una|uno)? {count:number}? ({type:known_type}|{list:member_words})"

/**
 * A rule test's known type, for a list under it (`ListsUnder`).
 * - `Scope.types` is typed narrowly (`ScopeList<TypeScope>`):  the concrete `RootScope` accepts plain `TypeScopeProps` too.
 */
function addPublicacion(scope: P.Scope) {
  ;(scope as P.RootScope).types.add({ name: "Publicación" })
}

/** A rule test's known type, for a list that tells of its changes (`AnnouncesChanges`, epic `data` P63). */
function addEdicion(scope: P.Scope) {
  ;(scope as P.RootScope).types.add({ name: "Edición" })
}

/** A rule test's private sign-up sheet, in a space, for a projection of it (`ProjectionOf`). */
/** A rule test's known type, for one thing at a place's own address (`OneThingAt`). */
function addEstado(scope: P.Scope) {
  ;(scope as P.RootScope).types.add({ name: "Estado" })
}

function addHojaDeInscripcion(scope: P.Scope) {
  scope.compile('hoja de inscripción es una carpeta de datos en "@rs/picnic-privado/inscripciones"', "block")
}

placesEs.addRule(
  Wording.specialize({
    ruleName: "place_kind",
    meanings: [
      "web_server",
      "graphql_server",
      "data_folder",
      "file",
      "plain_file",
      "room",
      "sheet",
      "excel_file",
      "google_sheet",
      "airtable",
      "atmosphere_space",
      "atmosphere_account",
      "model_server"
    ]
  }),
  {
    syntax:
      "((web_server:servidor web)|(graphql_server:servidor graphql)|(data_folder:carpeta de datos)|(excel_file:archivo de excel/i)|(file:archivo json)|(plain_file:archivo)|(room:sala)|(google_sheet:hoja de google)|(sheet:hoja de cálculo|hoja|archivo csv)|(airtable:airtable)|(atmosphere_space:espacio de atmosphere/i)|(atmosphere_account:cuenta de atmosphere/i|atmosphere/i)|(model_server:servidor de modelos))"
  }
)

placesEs.addRule(
  Wording.specialize({
    ruleName: "place_kind_here",
    meanings: ["database_on_this_device", "in_memory_database", "anthropic_model", "openai_model"]
  }),
  {
    syntax:
      "((database_on_this_device:base de datos en este dispositivo)|(in_memory_database:base de datos en memoria)|(anthropic_model:modelo de anthropic/i)|(openai_model:modelo de openai/i))"
  }
)

placesEs.addRule(Wording.specialize({ ruleName: "picked_file", meanings: ["you_pick", "on_this_device"] }), {
  syntax: "((you_pick:que eliges|que elijas)|(on_this_device:en este dispositivo))"
})

placesEs.addRule(
  Wording.specialize({ ruleName: "place_kind_each_person", meanings: ["personal_atmosphere_account"] }),
  { syntax: "(personal_atmosphere_account:cuenta personal de atmosphere/i|atmosphere/i personal)" }
)

placesEs.addRule(Negatable.specialize({ ruleName: "are_or_are_not" }), { syntax: "(es|está|(negated:no es|no está))" })

placesEs.addRule(Synonyms.specialize({ ruleName: "each_persons_own" }), { syntax: "personal" })

placesEs.addRule(CreatePlace, {
  syntax: `{type:type_words} es ${A} {kind:place_kind} {personal:each_persons_own}? (en|desde) {address:text} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario familiar es un servidor web en "https://api.example.com/v1"',
          [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "web server",',
            '  at: "https://api.example.com/v1",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(CreatePlace, {
  syntax: `{type:type_words} es ${A} {superType:type} (en|desde) {address:text} {with_nested_statements}?`
})
placesEs.addRule(CreatePlace, {
  syntax: `{type:type_words} es ${A} {kind:place_kind_here} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      tests: [
        // la base de datos del navegador:  nunca un archivo que se elige, aunque los dos digan "en este dispositivo"
        [
          "recetario familiar es una base de datos en este dispositivo",
          [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "database on this device",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(CreatePlace, {
  syntax: `{type:type_words} es ${A} {kind:place_kind} {picked:picked_file} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          "recetario familiar es un archivo json que eliges",
          [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "file",',
            "  picked: true,",
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          "recetario familiar es un archivo json en este dispositivo",
          [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "file",',
            "  picked: true,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(CreatePlace, {
  syntax: `{type:type_words} es ${A} {kind:place_kind_each_person} ((en|desde) {address:text})? {with_nested_statements}?`
})
placesEs.addRule(StoredOnThisDevice, {
  syntax: "{type:type_words} se guarda en este dispositivo (each_tab:, para cada pestaña)? {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          "ajustes se guarda en este dispositivo",
          [
            "export class Ajuste extends Place {}",
            "export const ajustes = core.place(new Ajuste(), {",
            '  name: "ajustes",',
            '  kind: "database on this device",',
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          "borrador se guarda en este dispositivo, para cada pestaña",
          [
            "export class Borrador extends Place {}",
            "export const borrador = core.place(new Borrador(), {",
            '  name: "borrador",',
            '  kind: "database on this device",',
            '  unclearNumbers: ",",',
            "  forEachTab: true",
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(StoredInMemory, {
  syntax: "{type:type_words} se guarda en memoria {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          "borradores se guarda en memoria",
          [
            "export class Borrador extends Place {}",
            "export const borradores = core.place(new Borrador(), {",
            '  name: "borradores",',
            '  kind: "in memory database",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(SavedInTheCloud, {
  syntax: "{type:type_words} se guarda en la nube {with_nested_statements}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          "recetario familiar se guarda en la nube",
          [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "the cloud",',
            '  at: "/api/places/spaces/personal/recetario-familiar",',
            "  checkedEvery: 5,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(SavedInTheCloud, { syntax: "{type:subject_it} (se guarda|vive) en la nube" })
placesEs.addRule(ProjectionOf, {
  syntax: `${THE}? {type:type_words} es una proyección de {source:expression} {with_nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      beforeEach: addHojaDeInscripcion,
      tests: [
        [
          'la hoja publicada es una proyección de la hoja de inscripción\n\t- dentro de "@rs/picnic"\n\t- mostrando de cada fila su persona y turno\n\t- solo donde su "estado" es "confirmado"',
          [
            "export class HojaPublicada extends Place {}",
            "export const hojaPublicada = core.place(new HojaPublicada(), {",
            '  name: "hoja_publicada",',
            '  kind: "data folder",',
            '  at: "/api/places/spaces/@rs/picnic",',
            "  projection: {",
            '    into: "@rs/picnic",',
            '    of: "/api/places/spaces/@rs/picnic-privado/inscripciones",',
            '    fields: ["persona", "turno"],',
            '    where: { estado: "confirmado" }',
            "  },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(ProjectedInto, { syntax: "dentro de {address:text}" })
placesEs.addRule(ProjectedFields, {
  syntax: "mostrando de (cada|toda) {thing:identifier} (su|sus) {fields:searched_fields}"
})
placesEs.addRule(ProjectedOnlyWhere, { syntax: "solo donde su {field:text} es {value:text}" })
placesEs.addRule(SignUpsFrom, {
  syntax: "abierta a inscripciones de {address:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'hoja de inscripción es una carpeta de datos en "picnic@rs/__private/inscripciones"\n\t- abierta a inscripciones de "picnic@rs/hoja"\n\t- solo sus asistentes añaden filas\n\t- como mucho 2 filas por cada turno',
          [
            "export class HojaDeInscripción extends Place {}",
            "export const hojaDeInscripción = core.place(new HojaDeInscripción(), {",
            '  name: "hoja_de_inscripción",',
            '  kind: "data folder",',
            '  at: "/api/places/spaces/picnic@rs/__private/inscripciones",',
            "  sheet: {",
            '    signUpsFrom: "picnic@rs/hoja",',
            '    onlyFrom: "asistentes",',
            '    mostEach: { field: "turno", most: 2 }',
            "  },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(RowsOnlyFrom, { syntax: "solo sus {list:identifier} añaden filas" })
placesEs.addRule(MostRowsEach, { syntax: "como mucho {most:number} filas (por|para) cada {field:identifier}" })
placesEs.addRule(RowsAllowedEach, {
  syntax: "cada persona (pide|añade) como mucho sus {field:text} {collection:identifier}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'hoja de inscripción es una carpeta de datos en "picnic@rs/__private/inscripciones"\n\t- solo sus asistentes añaden filas\n\t- como mucho 2 filas por cada turno\n\t- como mucho 40 filas por cada evento\n\t- cada persona pide como mucho sus "invitaciones" entradas\n\t- las entradas confirmadas se unen a "picnic@rs/__attendees"',
          [
            "export class HojaDeInscripción extends Place {}",
            "export const hojaDeInscripción = core.place(new HojaDeInscripción(), {",
            '  name: "hoja_de_inscripción",',
            '  kind: "data folder",',
            '  at: "/api/places/spaces/picnic@rs/__private/inscripciones",',
            "  sheet: {",
            '    onlyFrom: "asistentes",',
            '    mostEach: [{ field: "turno", most: 2 }, { field: "evento", most: 40 }],',
            '    allowance: { collection: "entradas", field: "invitaciones" },',
            '    joins: { collection: "entradas", address: "picnic@rs/__attendees" }',
            "  },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(ConfirmedJoin, {
  syntax: "(los|las) {collection:identifier} (confirmados|confirmadas) se unen a {address:text}"
})

placesEs.addRule(CollectionAt, { syntax: `${THE} {collection:plural_type} están en {path:text} {nested_statements}?` })
placesEs.addRule(CollectionAt, { syntax: `${THE} {collection:plural_type} se encuentran en {path:text}` })
placesEs.addRule(OneThingAt, {
  syntax: `(el|la) {type:singular_type} está en {path:text} {nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      beforeEach: addEstado,
      tests: [
        [
          'acme es un servidor web en "https://acme.test"\n\t- el estado está en "/api/status"',
          [
            "export class Acme extends Place {}",
            "export const acme = core.place(new Acme(), {",
            '  name: "acme",',
            '  kind: "web server",',
            '  at: "https://acme.test",',
            '  collections: { estados: { at: "/api/status", isOne: true } },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(SearchedAt, { syntax: `${THE} {collection:plural_type} se buscan en {path:text}` })
placesEs.addRule(PictureAt, {
  syntax: `${THE} {property:member_words} de ${A} {owner:known_type} es una imagen en {path:text}`
})
placesEs.addRule(PictureAt, {
  syntax: `${THE} {property:quoted_member} de ${A} {owner:known_type} es una imagen en {path:text}`
})
placesEs.addRule(FieldCalled, {
  syntax: `${THE} {property:member_words} de ${A} {owner:known_type} se (llama|llaman) {name:text}`
})
placesEs.addRule(FieldCalled, {
  syntax: `${THE} {property:quoted_member} de ${A} {owner:known_type} se (llama|llaman) {name:text}`
})
placesEs.addRule(KeyIfSet, { syntax: "{type:subject_implied} se autentica opcionalmente con el secreto {name:text}" })
placesEs.addRule(KeyIsSecret, { syntax: "{type:subject_implied} se autentica con el secreto {name:text}" })
placesEs.addRule(TokenFrom, {
  syntax: "{type:subject_implied} se autentica con un token de {address:text} ,? hecho con el secreto {name:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'acme es un servidor web en "https://acme.test"\n\tse autentica con un token de "https://auth.acme.test/api-keys/{key id}/token", hecho con el secreto "ACME_API_KEY"',
          [
            "export class Acme extends Place {}",
            "export const acme = core.place(new Acme(), {",
            '  name: "acme",',
            '  kind: "web server",',
            '  at: "https://acme.test",',
            '  keyNamed: "ACME_API_KEY",',
            '  tokenFrom: "https://auth.acme.test/api-keys/{key id}/token",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(TokenRenewedAt, {
  syntax: "{type:subject_its} token se renueva en {address:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'acme es un servidor web en "https://acme.test"\n\tse autentica con el secreto "ACME_TOKEN"\n\tsu token se renueva en "/api/auth/refresh"',
          [
            "export class Acme extends Place {}",
            "export const acme = core.place(new Acme(), {",
            '  name: "acme",',
            '  kind: "web server",',
            '  at: "https://acme.test",',
            '  keyNamed: "ACME_TOKEN",',
            '  renewsAt: "/api/auth/refresh",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(DataIsPrivate, {
  syntax: "{type:subject_its} datos son privados (,? guardados en {path:text})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'netbox es un servidor web en "https://demo.netbox.dev"\n\tsus datos son privados, guardados en "~/.spell/places/netbox"',
          [
            "export class Netbox extends Place {}",
            "export const netbox = core.place(new Netbox(), {",
            '  name: "netbox",',
            '  kind: "web server",',
            '  at: "https://demo.netbox.dev",',
            '  privateDataIn: "~/.spell/places/netbox",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
// las palabras viejas:  cada una se sigue leyendo, con un aviso que nombra la línea nueva
placesEs.addRule(OLD_KEY_IF_SET, { syntax: "{type:subject_its} clave opcional es el secreto {name:text}" })
placesEs.addRule(OLD_KEY_IS_SECRET, { syntax: "{type:subject_its} clave es el secreto {name:text}" })
placesEs.addRule(OLD_TOKEN_FROM, {
  syntax: "{type:subject_its} token viene de {address:text} ,? hecho con el secreto {name:text}"
})
placesEs.addRule(KeyWritten, { syntax: "{type:subject_implied} se autentica con {key:text}" })
placesEs.addRule(KeyWritten, { syntax: "{type:subject_its} clave es {key:text}" })
placesEs.addRule(KeyGoesInHeader, {
  syntax: "{type:subject_its} secreto va en su cabecera {name:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://example.com"\n\t- su secreto va en su cabecera "X-Api-Key"',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://example.com",',
            '  keyGoes: { header: "X-Api-Key" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(OLD_KEY_GOES_IN_HEADER, { syntax: "{type:subject_its} clave va en su cabecera {name:text}" })
placesEs.addRule(KeyGoesInAddress, {
  syntax: "{type:subject_its} secreto va en la dirección como {name:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://example.com"\n\t- su secreto va en la dirección como "api_key"',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://example.com",',
            '  keyGoes: { inAddress: "api_key" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(OLD_KEY_GOES_IN_ADDRESS, { syntax: "{type:subject_its} clave va en la dirección como {name:text}" })
// las líneas de un modelo (épica `solid-2-final` P35, Q43, su Q3)
placesEs.addRule(Wording.specialize({ ruleName: "model_company", meanings: ["anthropic", "openai"] }), {
  syntax: "((anthropic:anthropic/i)|(openai:openai/i))"
})
placesEs.addRule(ModelUsed, {
  syntax: "{type:subject_implied} usa {model:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'modelo es un modelo de anthropic\n\t- usa "claude-sonnet-5-5"\n\t- sus respuestas tienen como mucho 2000 tokens',
          [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "anthropic model",',
            '  model: "claude-sonnet-5-5",',
            "  mostTokens: 2000,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(RepliesAtMost, { syntax: "{type:subject_its} respuestas tienen como mucho {count:number} tokens" })
placesEs.addRule(RepliesAt, {
  syntax: "{type:subject_implied} contesta en {at:text} , como {shape:model_company}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'modelo es un servidor web en "https://api.anthropic.com"\n\t- contesta en "/v1/messages", como anthropic',
          [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "web server",',
            '  at: "https://api.anthropic.com",',
            '  replies: { at: "/v1/messages", shape: "anthropic" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(CheckedEvery, { syntax: "{type:subject_implied} se revisa cada {interval:measure_literal}" })
placesEs.addRule(CheckedEvery, { syntax: "{type:subject_implied} se revisa cada {number}" })
placesEs.addRule(CheckedEvery, { syntax: "{type:subject_implied} se revisa cada {unit:unit_words}" })
placesEs.addRule(HeldFor, {
  syntax: "{type:subject_implied} conserva lo que leyó durante {interval:measure_literal} después de que nada lo use",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'guerra de las galaxias es un servidor web en "https://swapi.py4e.com/api"\n\t- conserva lo que leyó durante 5 minutos después de que nada lo use',
          [
            "export class GuerraDeLasGalaxias extends Place {}",
            "export const guerraDeLasGalaxias = core.place(new GuerraDeLasGalaxias(), {",
            '  name: "guerra_de_las_galaxias",',
            '  kind: "web server",',
            '  at: "https://swapi.py4e.com/api",',
            "  holdFor: 300,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(FreshFor, {
  syntax: "{type:subject_implied} está al día durante {interval:measure_literal}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'guerra de las galaxias es un servidor web en "https://swapi.py4e.com/api"\n\t- está al día durante 30 segundos',
          [
            "export class GuerraDeLasGalaxias extends Place {}",
            "export const guerraDeLasGalaxias = core.place(new GuerraDeLasGalaxias(), {",
            '  name: "guerra_de_las_galaxias",',
            '  kind: "web server",',
            '  at: "https://swapi.py4e.com/api",',
            "  freshFor: 30,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(NeverChanges, {
  syntax: "{type:subject_implied} nunca cambia",
  tests: [
    {
      compileAs: "block",
      beforeEach: addEstado,
      tests: [
        [
          'acme es un servidor web en "https://acme.test"\n\t- el estado está en "/api/status"\n\t\t- nunca cambia',
          [
            "export class Acme extends Place {}",
            "export const acme = core.place(new Acme(), {",
            '  name: "acme",',
            '  kind: "web server",',
            '  at: "https://acme.test",',
            "  collections: { estados: {",
            '    at: "/api/status",',
            "    isOne: true,",
            "    neverChanges: true",
            "  } },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(ReadWait, {
  syntax: "espera hasta {interval:measure_literal} (una respuesta|a que empiece la respuesta)",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'guerra de las galaxias es un servidor web en "https://swapi.py4e.com/api"\n\t- espera hasta 2 minutos una respuesta',
          [
            "export class GuerraDeLasGalaxias extends Place {}",
            "export const guerraDeLasGalaxias = core.place(new GuerraDeLasGalaxias(), {",
            '  name: "guerra_de_las_galaxias",',
            '  kind: "web server",',
            '  at: "https://swapi.py4e.com/api",',
            "  readWait: 120,",
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          'guerra de las galaxias es un servidor web en "https://swapi.py4e.com/api"\n\t- espera hasta 45 segundos a que empiece la respuesta',
          [
            "export class GuerraDeLasGalaxias extends Place {}",
            "export const guerraDeLasGalaxias = core.place(new GuerraDeLasGalaxias(), {",
            '  name: "guerra_de_las_galaxias",',
            '  kind: "web server",',
            '  at: "https://swapi.py4e.com/api",',
            "  readWait: 45,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(ReadWait, { syntax: "espera hasta {number} (una respuesta|a que empiece la respuesta)" })
placesEs.addRule(AnnouncesChanges, {
  syntax: "{type:subject_implied} avisa de los cambios en {path:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'caja de recetas es un servidor web en "/api/recetas"\n\t- avisa de los cambios en "/api/recetas/cambios"',
          [
            "export class CajaDeRecetas extends Place {}",
            "export const cajaDeRecetas = core.place(new CajaDeRecetas(), {",
            '  name: "caja_de_recetas",',
            '  kind: "web server",',
            '  at: "/api/recetas",',
            '  announces: { at: "/api/recetas/cambios" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    },
    {
      compileAs: "block",
      beforeEach: addEdicion,
      tests: [
        [
          'wiki es un servidor web en "https://es.wikipedia.org/w/api.php"\n\t- las ediciones están en "?action=query&list=recentchanges"\n\t\t- avisa de los cambios en "https://stream.wikimedia.org/v2/stream/recentchange"',
          [
            "export class Wiki extends Place {}",
            "export const wiki = core.place(new Wiki(), {",
            '  name: "wiki",',
            '  kind: "web server",',
            '  at: "https://es.wikipedia.org/w/api.php",',
            '  collections: { ediciones: { at: "?action=query&list=recentchanges", announces: "https://stream.wikimedia.org/v2/stream/recentchange" } },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(Wording.specialize({ ruleName: "day_half", meanings: ["am", "pm"] }), {
  syntax: "((am:de la mañana|am|AM)|(pm:de la tarde|de la noche|pm|PM))"
})
placesEs.addRule(Wording.specialize({ ruleName: "clock_zone", meanings: ["utc", "local"] }), {
  syntax: "((utc:UTC|utc)|(local:hora local))"
})
placesEs.addRule(CheckedAt, {
  syntax:
    "{type:subject_implied} se revisa una vez al día (a (la|las) {hour:number} (: {minute:number})? {half:day_half}? {zone:clock_zone}?)?"
})
placesEs.addRule(CheckedAt, {
  syntax:
    "{type:subject_implied} se revisa cada día a (la|las) {hour:number} (: {minute:number})? {half:day_half}? {zone:clock_zone}?"
})
placesEs.addRule(Wording.specialize({ ruleName: "size_unit", meanings: ["kb", "mb", "gb"] }), {
  syntax: "((kb:KB|kilobytes)|(mb:MB|megabytes)|(gb:GB|gigabytes))"
})
placesEs.addRule(KeptOnDevice, {
  syntax: "guarda una copia en cada dispositivo (, hasta {size:number} {unit:size_unit})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'guerra de las galaxias es un servidor web en "https://swapi.py4e.com/api"\n\t- guarda una copia en cada dispositivo, hasta 20 MB',
          [
            "export class GuerraDeLasGalaxias extends Place {}",
            "export const guerraDeLasGalaxias = core.place(new GuerraDeLasGalaxias(), {",
            '  name: "guerra_de_las_galaxias",',
            '  kind: "web server",',
            '  at: "https://swapi.py4e.com/api",',
            "  keptOnDevice: 20000000,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
// sus palabras viejas, `este dispositivo`:  lo mismo, con un aviso (una forma vieja, `each-device`;  épica `data` Q126)
placesEs.addRule(KeptOnDevice, {
  syntax: "guarda una copia en este dispositivo (, hasta {size:number} {unit:size_unit})?"
})
placesEs.addRule(VersionsIn, { syntax: "{type:subject_its} versión está en {field:text}" })
placesEs.addRule(IdColumn, { syntax: "{type:subject_its} identificador está en {column:text}" })
/** A type's own id, in its block (epic `data` P67, Q148):  the field-name rule's words. */
placesEs.addRule(IdColumn, { syntax: "{type:subject_its} identificador se llama {column:text}" })
placesEs.addRule(RowsIn, {
  syntax: "{type:subject_its} filas están en (el {inner:text} de)? (el {outer:text} de)? su? {field:text}"
})
// packs: none RowsIn -- English's old words, "its rows are its ...":  Spanish has only "sus filas están en ..."
placesEs.addRule(NextPageIn, {
  syntax:
    "{type:subject_its} página siguiente está en (el {inner:text} de)? (el {outer:text} de)? su? {field:text} (, devuelta como {param:text})?"
})
placesEs.addRule(NextPageInLink, { syntax: "{type:subject_its} página siguiente está en su cabecera {header:text}" })
placesEs.addRule(NextPageByOffset, {
  syntax: "{type:subject_its} página siguiente se pide con ({limit:text} y)? {offset:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'museo met es un servidor web en "https://collectionapi.metmuseum.org"\n\t- su página siguiente se pide con "limit" y "offset"',
          [
            "export class MuseoMet extends Place {}",
            "export const museoMet = core.place(new MuseoMet(), {",
            '  name: "museo_met",',
            '  kind: "web server",',
            '  at: "https://collectionapi.metmuseum.org",',
            '  pagesByOffset: { limit: "limit", offset: "offset" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(NextPageByLastId, {
  syntax:
    "{type:subject_its} página siguiente se pide con ({limit:text} y)? el último id como {param:text} (, hasta que (el {inner:text} de)? su {field:text} sea no)?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'stripe es un servidor web en "https://stripe.test"\n\t- su página siguiente se pide con "limit" y el último id como "starting_after", hasta que su "has_more" sea no',
          [
            "export class Stripe extends Place {}",
            "export const stripe = core.place(new Stripe(), {",
            '  name: "stripe",',
            '  kind: "web server",',
            '  at: "https://stripe.test",',
            "  pagesByLastId: {",
            '    limit: "limit",',
            '    param: "starting_after",',
            '    moreIn: "has_more"',
            "  },",
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          'tienda es un servidor web en "https://tienda.test"\n\t- su página siguiente se pide con el último id como "after", hasta que el "more" de su "paging" sea no',
          [
            "export class Tienda extends Place {}",
            "export const tienda = core.place(new Tienda(), {",
            '  name: "tienda",',
            '  kind: "web server",',
            '  at: "https://tienda.test",',
            '  pagesByLastId: { param: "after", moreIn: "paging.more" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          'tienda es un servidor web en "https://tienda.test"\n\t- su página siguiente se pide con el último id como "after"',
          [
            "export class Tienda extends Place {}",
            "export const tienda = core.place(new Tienda(), {",
            '  name: "tienda",',
            '  kind: "web server",',
            '  at: "https://tienda.test",',
            '  pagesByLastId: { param: "after" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(NextPageByNumber, {
  syntax:
    "{type:subject_its} página siguiente se pide por número con ({limit:text} y)? {page:text} (, contando desde {first:number})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'github es un servidor web en "https://github.test"\n\t- su página siguiente se pide por número con "per_page" y "page"',
          [
            "export class Github extends Place {}",
            "export const github = core.place(new Github(), {",
            '  name: "github",',
            '  kind: "web server",',
            '  at: "https://github.test",',
            '  pagesByNumber: { limit: "per_page", page: "page" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          'spring es un servidor web en "https://spring.test"\n\t- su página siguiente se pide por número con "size" y "page", contando desde 0',
          [
            "export class Spring extends Place {}",
            "export const spring = core.place(new Spring(), {",
            '  name: "spring",',
            '  kind: "web server",',
            '  at: "https://spring.test",',
            "  pagesByNumber: {",
            '    limit: "size",',
            '    page: "page",',
            "    first: 0",
            "  },",
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          'blog es un servidor web en "https://blog.test"\n\t- su página siguiente se pide por número con "p"',
          [
            "export class Blog extends Place {}",
            "export const blog = core.place(new Blog(), {",
            '  name: "blog",',
            '  kind: "web server",',
            '  at: "https://blog.test",',
            '  pagesByNumber: { page: "p" },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(FiltersBy, {
  syntax: "{type:subject_implied} filtra por todos los campos",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://recetario.test"\n\t- filtra por todos los campos',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://recetario.test",',
            '  filters: "every field",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(FiltersBy, {
  syntax: "{type:subject_implied} filtra por {fields:searched_fields}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://recetario.test"\n\t- filtra por cocina y tiempo',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://recetario.test",',
            '  filters: ["cocina", "tiempo"],',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(FiltersByAnyField, {
  syntax: "{type:subject_implied} se puede filtrar por cualquier campo ,? con {field:text} y {value:text}"
})
placesEs.addRule(FiltersByAnyField, {
  syntax: `${THE}? {collection:plural_type} se pueden filtrar por cualquier campo ,? con {field:text} y {value:text}`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://recetario.test"\n\t- las recetas están en "/api/recipes"\n\t\t- las recetas se pueden filtrar por cualquier campo, con "field" y "value"',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://recetario.test",',
            "  collections: { recetas: {",
            '    at: "/api/recipes",',
            '    filters: "every field",',
            '    filteredWith: { field: "field", value: "value" }',
            "  } },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(SortsBy, { syntax: "{type:subject_implied} ordena por todos los campos (con {param:text})?" })
placesEs.addRule(SortsBy, {
  syntax: "{type:subject_implied} ordena por {fields:searched_fields} (con {param:text})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://recetario.test"\n\t- ordena por titulo y fecha con "order"',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://recetario.test",',
            '  sorts: ["titulo", "fecha"],',
            '  sortedWith: "order",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(SortsWith, { syntax: "{type:subject_implied} ordena con {param:text}" })
placesEs.addRule(SortDirection, {
  syntax:
    "((descending:de más reciente a más antiguo|de mas reciente a mas antiguo)|(ascending:de más antiguo a más reciente|de mas antiguo a mas reciente)) con {param:text} como {value:text}"
})
placesEs.addRule(SortsByAnyField, {
  syntax: "{type:subject_implied} se puede ordenar por cualquier campo ,? con {param:text} {nested_statements}?"
})
placesEs.addRule(SortsByAnyField, {
  syntax: `${THE}? {collection:plural_type} se pueden ordenar por cualquier campo ,? con {param:text} {nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://recetario.test"\n\t- las recetas están en "/api/recipes"\n\t\t- las recetas se pueden ordenar por cualquier campo, con "sort"\n\t\t\t- de más reciente a más antiguo con "order" como "desc"',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://recetario.test",',
            "  collections: { recetas: {",
            '    at: "/api/recipes",',
            '    sorts: "every field",',
            '    sortedWith: "sort",',
            '    sortDirections: { param: "order", descending: "desc" }',
            "  } },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(NamedSortField)
placesEs.addRule(NamedSort, { syntax: "{name:text} como {value:text} (, por {field:named_sort_field})?" })
placesEs.addRule(NamedSorts, { syntax: "{type:subject_implied} se puede ordenar por :? {nested_statements}" })
placesEs.addRule(NamedSorts, {
  syntax: `${THE}? {collection:plural_type} se pueden ordenar por :? {nested_statements}`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'recetario es un servidor web en "https://recetario.test"\n\t- las recetas están en "/api/recipes"\n\t\t- ordena con "order_by"\n\t\t- las recetas se pueden ordenar por:\n\t\t\t- "creación" como "created_at"\n\t\t\t- "última vez" como "recency", por cocinada-en',
          [
            "export class Recetario extends Place {}",
            "export const recetario = core.place(new Recetario(), {",
            '  name: "recetario",',
            '  kind: "web server",',
            '  at: "https://recetario.test",',
            "  collections: { recetas: {",
            '    sortedWith: "order_by",',
            '    at: "/api/recipes",',
            "    sortOrders: [{",
            '      name: "creación",',
            '      as: "created_at",',
            '      field: "createdAt"',
            "    }, {",
            '      name: "últimaVez",',
            '      as: "recency",',
            '      field: "cocinadaEn"',
            "    }]",
            "  } },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(GivesFieldsNamedIn, {
  syntax: "{type:subject_implied} da solo los campos nombrados en {param:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'paises es un servidor web en "https://paises.test"\n\t- da solo los campos nombrados en "response_fields"',
          [
            "export class Paise extends Place {}",
            "export const paises = core.place(new Paise(), {",
            '  name: "paises",',
            '  kind: "web server",',
            '  at: "https://paises.test",',
            '  fieldsNamedIn: "response_fields",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(GivesManyAtOnce, {
  syntax: "{type:subject_implied} da muchos a la vez por {param:text}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'tienda es un servidor web en "https://example.com/api"\n\t- da muchos a la vez por "ids"',
          [
            "export class Tienda extends Place {}",
            "export const tienda = core.place(new Tienda(), {",
            '  name: "tienda",',
            '  kind: "web server",',
            '  at: "https://example.com/api",',
            '  manyAtOnceBy: "ids",',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
// leído por el servidor de páginas de Spell, primero de las respuestas guardadas de su despliegue
placesEs.addRule(SavedFirst, {
  syntax: "{type:subject_implied} lee primero sus respuestas guardadas",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'piezas es un servidor web en "https://piezas.test"\n\t- lee primero sus respuestas guardadas',
          [
            "export class Pieza extends Place {}",
            "export const piezas = core.place(new Pieza(), {",
            '  name: "piezas",',
            '  kind: "web server",',
            '  at: "https://piezas.test",',
            "  savedFirst: true,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(IsReadOnly, {
  syntax: "{type:subject_implied} es de solo lectura",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'paises es un servidor web en "https://paises.test"\n\t- es de solo lectura',
          [
            "export class Paise extends Place {}",
            "export const paises = core.place(new Paise(), {",
            '  name: "paises",',
            '  kind: "web server",',
            '  at: "https://paises.test",',
            "  readOnly: true,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(ListsUnder, {
  syntax: `${THE} {property:member_words} de ${A} {owner:known_type} (están|está) en {path:text} {nested_statements}?`,
  tests: [
    {
      compileAs: "block",
      beforeEach: addPublicacion,
      tests: [
        [
          'typicode es un servidor web en "https://jsonplaceholder.typicode.com"\n\t- los comentarios de una publicación están en "/posts/{id}/comments"',
          [
            "export class Typicode extends Place {}",
            "export const typicode = core.place(new Typicode(), {",
            '  name: "typicode",',
            '  kind: "web server",',
            '  at: "https://jsonplaceholder.typicode.com",',
            '  listsUnder: { publicaciones: { comentarios: "/posts/{id}/comments" } },',
            '  unclearNumbers: ","',
            "})"
          ]
        ],
        [
          'typicode es un servidor web en "https://jsonplaceholder.typicode.com"\n\t- el resumen de una publicación está en "/posts/{id}/summary"',
          [
            "export class Typicode extends Place {}",
            "export const typicode = core.place(new Typicode(), {",
            '  name: "typicode",',
            '  kind: "web server",',
            '  at: "https://jsonplaceholder.typicode.com",',
            '  listsUnder: { publicaciones: { resumen: "/posts/{id}/summary" } },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    },
    {
      compileAs: "statement",
      beforeEach: addPublicacion,
      tests: [
        {
          title: "solo bajo un lugar",
          input: 'los comentarios de una publicación están en "/posts/{id}/comments"',
          js: undefined
        }
      ]
    }
  ]
})
placesEs.addRule(ListsUnder, {
  syntax: `${THE} {property:quoted_member} de ${A} {owner:known_type} (están|está) en {path:text} {nested_statements}?`
})
placesEs.addRule(ListsGiveOnly, {
  syntax: "{type:subject_its} listas solo dan {field:text} (y {more:text})? de cada uno"
})
placesEs.addRule(PageSizeIs, {
  syntax: "{type:subject_implied} da hasta {size:number} a la vez (, pedidos con {param:text})?"
})
placesEs.addRule(RequestsASecond, {
  syntax: "{type:subject_implied} acepta hasta {most:number} peticiones por segundo",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'museo met es un servidor web en "https://collectionapi.metmuseum.org"\n\t- acepta hasta 80 peticiones por segundo',
          [
            "export class MuseoMet extends Place {}",
            "export const museoMet = core.place(new MuseoMet(), {",
            '  name: "museo_met",',
            '  kind: "web server",',
            '  at: "https://collectionapi.metmuseum.org",',
            "  mostPerSecond: 80,",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(Wording.specialize({ ruleName: "numbers_or_names", meanings: ["numbers", "names"] }), {
  syntax: "((numbers:los números)|(names:los nombres))"
})
placesEs.addRule(WritesLike, { syntax: "{type:subject_implied} escribe {what:numbers_or_names} como {example:text}" })
placesEs.addRule(SearchedFields, { syntax: "[{identifier} (,|y|e)]" })
// antes de `searches_with`, que también lee `todo` como el nombre de un campo
placesEs.addRule(SearchesEverything, {
  syntax: "{type:subject_implied} busca en todo con {param:text} (en {path:text})?",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'museo met es un servidor web en "https://collectionapi.metmuseum.org"\n\t- busca en todo con "q" en "/v1.1/search"',
          [
            "export class MuseoMet extends Place {}",
            "export const museoMet = core.place(new MuseoMet(), {",
            '  name: "museo_met",',
            '  kind: "web server",',
            '  at: "https://collectionapi.metmuseum.org",',
            "  searches: {",
            '    param: "q",',
            "    fields: [],",
            '    at: "/v1.1/search"',
            "  },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(SearchesWith, {
  syntax: "{type:subject_implied} busca (en)? {fields:searched_fields} con {param:text}"
})
placesEs.addRule(CollectionSearchedWith, {
  syntax: `${THE} {collection:plural_type} se buscan con {param:text} (en {path:text})?`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'github es un servidor web en "https://api.github.com"\n\t- los repositorios se buscan con "q" en "/search/repositories"',
          [
            "export class Github extends Place {}",
            "export const github = core.place(new Github(), {",
            '  name: "github",',
            '  kind: "web server",',
            '  at: "https://api.github.com",',
            "  collections: { repositorios: {",
            "    searches: {",
            '      param: "q",',
            "      fields: [],",
            '      at: "/search/repositories"',
            "    },",
            '    at: "/search/repositories",',
            "    searchedOnly: true",
            "  } },",
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(AskedBy, {
  syntax: `${THE} {collection:plural_type} se piden por (su|sus)? {fields:searched_fields}`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'open meteo es un servidor web en "https://api.open-meteo.com"\n\t- los pronósticos se piden por su latitud y longitud',
          [
            "export class OpenMeteo extends Place {}",
            "export const openMeteo = core.place(new OpenMeteo(), {",
            '  name: "open_meteo",',
            '  kind: "web server",',
            '  at: "https://api.open-meteo.com",',
            '  collections: { pronósticos: { askedBy: ["latitud", "longitud"] } },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(ReadOnStartup, {
  syntax: `${THE} {collection:plural_type} se leen al arrancar`,
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'tienda es un servidor web en "https://tienda.test"\n\t- los artículos se leen al arrancar\nun artículo es una cosa',
          [
            "export class Tienda extends Place {}",
            "export const tienda = core.place(new Tienda(), {",
            '  name: "tienda",',
            '  kind: "web server",',
            '  at: "https://tienda.test",',
            '  readOnStartup: ["Artículo"],',
            '  unclearNumbers: ","',
            "})",
            "export class Artículo extends Thing {}"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(AccountIncluded, { syntax: "{type:subject_implied} incluye la cuenta {account:text}" })
placesEs.addRule(Synonyms.specialize({ ruleName: "operation_with" }), { syntax: "con" })
placesEs.addRule(OperationAt, { syntax: "para {signature:method_signature} está en {path:text} {nested_statements}?" })
placesEs.addRule(Wording.specialize({ ruleName: "operation_method", meanings: ["post", "put", "patch", "delete"] }), {
  syntax: "((post:envía a)|(put:reemplaza en)|(patch:cambia en)|(delete:borra en))"
})
placesEs.addRule(OperationAt, {
  syntax: "para {signature:method_signature} ,? {method:operation_method} {path:text} {nested_statements}?"
})
placesEs.addRule(OperationInput, {
  syntax: "su {input:quoted_member} (es|son) {specifier:outline_specifier}"
})

placesEs.addRule(SavedInPlace, { syntax: "{type:subject_it} (se guarda|vive) en {place:expression}" })
placesEs.addRule(SavedInPlace, { syntax: `${A} {type:known_type} (se guarda|vive) en {place:expression}` })
placesEs.addRule(SavedInPlace, { syntax: "{type:subject_implied} (se guarda|vive) en {place:expression}" })

/** A type's own lines about its list, in its own block (epic `data` P67):  not OK'd yet, listed for Owen. */
placesEs.addRule(TypeLoadedFrom, {
  syntax: "{type:subject_implied} se carga desde {place:expression} en {path:text}"
})
placesEs.addRule(TypeLoadedFrom, { syntax: "{type:subject_implied} se carga desde {path:text}" })
placesEs.addRule(ManyLoadedFrom, { syntax: "(muchos|muchas) se cargan desde {path:text}" })
placesEs.addRule(ListLoadedFrom, {
  syntax: "{owner:subject_its} {property:member_words} (se cargan|se carga) desde {path:text} {nested_statements}?"
})
placesEs.addRule(ListLoadedFrom, {
  syntax: "{owner:subject_its} {property:quoted_member} (se cargan|se carga) desde {path:text} {nested_statements}?"
})
placesEs.addRule(SearchedAt, { syntax: "{collection:subject_implied} se busca en {path:text}" })
placesEs.addRule(CollectionSearchedWith, {
  syntax: "{collection:subject_implied} se busca con {param:text} (en {path:text})?"
})
placesEs.addRule(AskedBy, { syntax: "{collection:subject_implied} se pide por (su|sus)? {fields:searched_fields}" })
placesEs.addRule(ReadOnStartup, { syntax: "{collection:subject_implied} se lee al arrancar" })
placesEs.addRule(PictureAt, { syntax: "{owner:subject_its} {property:quoted_member} es una imagen en {path:text}" })
placesEs.addRule(PictureAt, { syntax: "{owner:subject_its} {property:member_words} es una imagen en {path:text}" })

placesEs.addRule(KeepsNoTimes, { syntax: "{type:subject_implied} no guarda fechas" })
placesEs.addRule(KeepsNoTimes, { syntax: `${A} {type:known_type} no guarda fechas` })

// lo que un lugar deja hacer con las cosas de un tipo (epic `data` P49):  `operaciones activas: añadir, cambiar`
placesEs.addRule(Wording.specialize({ ruleName: "operation_word", meanings: [...OPERATION_MEANINGS] }), {
  syntax: "((read:leer)|(add:añadir)|(change:cambiar)|(delete:borrar)|(all:todas))"
})
placesEs.addRule(OperationName, {
  tests: [
    { tests: [["añadir", "añadir"], { title: "un nombre empieza en minúscula", input: "Añadir", js: undefined }] }
  ]
})
placesEs.addRule(OperationNames, { syntax: "[{operation_name} (,|y|e|o|u)]" })
placesEs.addRule(EnabledOperations, {
  syntax: "(las)? operaciones activas (son)? :? {operations:operation_names}",
  tests: [
    {
      compileAs: "block",
      beforeEach: addNetboxEs,
      tests: [
        [
          'un "trabajo" es una cosa\n\tvive en netbox\n\toperaciones activas: añadir, cambiar, completar',
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"],',
            "    operations: [",
            '      "add",',
            '      "change",',
            '      "completar"',
            "    ], select: [] }",
            "",
            "  // vive en netbox",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}"
          ],
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"],',
            "    operations: [",
            '      "add",',
            '      "change",',
            '      "completar"',
            "    ], select: [] }",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}"
          ]
        ],
        [
          'un "trabajo" es una cosa\n\tvive en netbox\n\toperaciones activas: leer',
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"],',
            '    operations: ["read"], select: [] }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}"
          ],
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"],',
            '    operations: ["read"], select: [] }',
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}"
          ]
        ],
        [
          'netbox es un servidor web en "https://demo.netbox.dev"\n\tlos trabajos están en "/api/jobs"\n\t\toperaciones activas: leer, añadir',
          [
            "export class Netbox extends Place {}",
            "export const netbox = core.place(new Netbox(), {",
            '  name: "netbox",',
            '  kind: "web server",',
            '  at: "https://demo.netbox.dev",',
            '  collections: { trabajos: { at: "/api/jobs", operations: ["read", "add"] } },',
            '  unclearNumbers: ","',
            "})"
          ]
        ]
      ]
    }
  ]
})
placesEs.addRule(EnabledOperations, {
  syntax: "todas las operaciones están desactivadas",
  tests: [
    {
      compileAs: "block",
      beforeEach: addNetboxEs,
      tests: [
        [
          'una "sesión" es una cosa\n\tvive en netbox\n\ttodas las operaciones están desactivadas',
          [
            "export class Sesión extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "sesiones",',
            '    times: ["created", "modified"],',
            "    operations: [], select: [] }",
            "",
            "  // vive en netbox",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}"
          ],
          [
            "export class Sesión extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "sesiones",',
            '    times: ["created", "modified"],',
            "    operations: [], select: [] }",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}"
          ]
        ]
      ]
    }
  ]
})

// si un tipo leído de la descripción de una API se probó en su servidor (epic `data` P49):  `este tipo está verificado`
placesEs.addRule(Wording.specialize({ ruleName: "verify_state", meanings: ["verified", "failed", "unverified"] }), {
  syntax: "((verified:verificado)|(failed:falló|fallido)|(unverified:sin verificar))"
})
placesEs.addRule(TypeVerified, {
  syntax: "este? tipo (está|es)? {state:verify_state}",
  tests: [
    {
      compileAs: "block",
      beforeEach: addNetboxEs,
      tests: [
        [
          'un "trabajo" es una cosa\n\tvive en netbox\n\teste tipo está verificado',
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"], select: [] }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}"
          ],
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"], select: [] }',
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}"
          ]
        ],
        [
          'un "trabajo" es una cosa\n\tvive en netbox\n\teste tipo falló',
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"], select: [] }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}"
          ],
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"], select: [] }',
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}"
          ]
        ],
        [
          'un "trabajo" es una cosa\n\tvive en netbox\n\teste tipo está sin verificar',
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"], select: [] }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // vive en netbox",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}"
          ],
          [
            "export class Trabajo extends Thing {",
            "  static savedIn = {",
            '    place: "netbox",',
            '    collection: "trabajos",',
            '    times: ["created", "modified"], select: [] }',
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // vive en netbox",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}"
          ]
        ]
      ]
    }
  ]
})

placesEs.addRule(WhileWaitingSay, {
  syntax: "mientras (espera|carga) decir {text:expression}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ['mientras espera decir "Cargando Trabajos..."', 'core.readRider("waitingSay", () => "Cargando Trabajos...")']
      ]
    }
  ]
})
placesEs.addRule(WhileWaiting, { syntax: "mientras (espera|carga) (:|,)? {statement_body}?" })
placesEs.addRule(IfThereAreNone, { syntax: "si no hay (ninguno|ninguna|nada) (:|,)? {statement_body}?" })
placesEs.addRule(IfThatFailsSay, { syntax: "si falla decir {text:expression}" })
placesEs.addRule(ShowThemPaged, { syntax: "mostrarlos en (páginas|paginas)" })
placesEs.addRule(ShowThemAll, { syntax: "mostrarlos todos" })
placesEs.addRule(ShowThemAtATime, {
  syntax: "mostrarlos de {size:number} en {same:number}",
  tests: [
    {
      compileAs: "statement",
      tests: [
        ["mostrarlos de 12 en 12", 'core.readRider("pageSize", () => 12)'],
        { title: "the same number, twice", input: "mostrarlos de 12 en 10", js: undefined }
      ]
    }
  ]
})
placesEs.addRule(ShowThemIn, { syntax: "mostrarlos en :? {statement_body}?" })
placesEs.addRule(ShowItAllIn, { syntax: "mostrar todo en :? {statement_body}?" })
placesEs.addRule(IfThatFails, { syntax: "si falla (:|,)? {statement_body}?" })

placesEs.addRule(InOneGo, {
  syntax: "de una vez (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "statement",
      tests: [["de una vez: imprimir 1", "await core.inOneGo(() => core.console.log(1))"]]
    }
  ]
})
placesEs.addRule(DraftOf, {
  syntax: "un borrador de {thing:operand}",
  tests: [{ compileAs: "expression", tests: [["un borrador de cosa", undefined]] }]
})
placesEs.addRule(SaveDraft, {
  syntax: "guardar {draft:known_type}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: ["recetario familiar es un archivo json que eliges", "para guardarlo", "\tguardar recetario familiar"],
          js: [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "file",',
            "  picked: true,",
            '  unclearNumbers: ","',
            "})",
            "export function guardarlo() {",
            '  return core.asAction({ undoneAs: "Guardarlo" }, function* () {',
            '    yield core.savePickedFile("recetario_familiar")',
            "  })",
            "}"
          ],
          ts: [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "file",',
            "  picked: true,",
            '  unclearNumbers: ","',
            "})",
            "export function guardarlo() {",
            '  return core.asAction({ undoneAs: "Guardarlo" }, function* () {',
            '    yield* core.waitFor(core.savePickedFile("recetario_familiar"))',
            "  })",
            "}"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(SaveDraft, { syntax: "guardar {draft:expression}" })
placesEs.addRule(PickFileFor, {
  syntax: "elige un archivo para {place:known_type}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "recetario familiar es un archivo json que eliges",
            "para abrir",
            "\telige un archivo para recetario familiar"
          ],
          js: [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "file",',
            "  picked: true,",
            '  unclearNumbers: ","',
            "})",
            "export function abrir() {",
            '  return core.asAction({ undoneAs: "Abrir" }, function* () {',
            '    yield core.pickFileFor("recetario_familiar")',
            "  })",
            "}"
          ],
          ts: [
            "export class RecetarioFamiliar extends Place {}",
            "export const recetarioFamiliar = core.place(new RecetarioFamiliar(), {",
            '  name: "recetario_familiar",',
            '  kind: "file",',
            "  picked: true,",
            '  unclearNumbers: ","',
            "})",
            "export function abrir() {",
            '  return core.asAction({ undoneAs: "Abrir" }, function* () {',
            '    yield* core.waitFor(core.pickFileFor("recetario_familiar"))',
            "  })",
            "}"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(DiscardDraft, { syntax: "descartar {draft:expression}" })
placesEs.addRule(CancelAction, { syntax: `(parar|cancelar) ${THE}? {action:identifier}` })
placesEs.addRule(ReloadThings, { syntax: `recargar ${THE} {type:plural_type}` })
placesEs.addRule(TryAgain, {
  syntax: "reintentar",
  tests: [{ compileAs: "statement", tests: [["reintentar", "core.reloadSaved()"]] }]
})

// las acciones de un servidor (epic `data` P50):  por identificador, envueltas, y los pasos cuando una falla
placesEs.addRule(ThingById, {
  syntax: "{type:known_type} {id:number}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "una tarea es una cosa",
            'trabajo es un servidor web en "https://jobs.test":',
            '\t- para completar una tarea está en "/tareas/{id}/completar"',
            "una tarea:",
            "\t- se guarda en trabajo",
            "para terminar",
            "\tcompletar tarea 7151"
          ],
          js: [
            "export class Tarea extends Thing {",
            "  completar(props = {}) {",
            "    return core.steps(this, function* completar() {",
            "      return yield core.callPlace(",
            '        "trabajo",',
            '        "completar",',
            "        this,",
            "        props",
            "      )",
            "    })",
            "  }",
            "",
            "  static savedIn = {",
            '    place: "trabajo",',
            '    collection: "tareas",',
            '    times: ["created", "modified"]',
            "  }",
            "",
            "  // se guarda en trabajo",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // se guarda en trabajo",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}",
            'core.describeAction(Tarea, "completar", { title: "Completar Tarea", callsServer: true, cantBeUndone: "keeps history" })',
            "export class Trabajo extends Place {}",
            "export const trabajo = core.place(new Trabajo(), {",
            '  name: "trabajo",',
            '  kind: "web server",',
            '  at: "https://jobs.test",',
            '  operations: { completar: "/tareas/{id}/completar" },',
            '  unclearNumbers: ","',
            "})",
            "export function terminar() {",
            '  return core.asAction({ undoneAs: "Terminar" }, function* () {',
            "    return yield (yield core.savedThingOrMissing(Tarea, 7151)).completar()",
            "  })",
            "}"
          ],
          ts: [
            "export class Tarea extends Thing {",
            "  completar(props: Object = {}) {",
            "    return core.steps(this, function* completar() {",
            '      return yield* core.waitFor(core.callPlace("trabajo", "completar", this, props))',
            "    })",
            "  }",
            "",
            "  static savedIn = {",
            '    place: "trabajo",',
            '    collection: "tareas",',
            '    times: ["created", "modified"]',
            "  }",
            "",
            "  // se guarda en trabajo",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // se guarda en trabajo",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}",
            'core.describeAction(Tarea, "completar", { title: "Completar Tarea", callsServer: true, cantBeUndone: "keeps history" })',
            "export class Trabajo extends Place {}",
            "export const trabajo = core.place(new Trabajo(), {",
            '  name: "trabajo",',
            '  kind: "web server",',
            '  at: "https://jobs.test",',
            '  operations: { completar: "/tareas/{id}/completar" },',
            '  unclearNumbers: ","',
            "})",
            "export function terminar() {",
            '  return core.asAction({ undoneAs: "Terminar" }, function* () {',
            "    return yield* core.waitFor((yield* core.waitFor(core.savedThingOrMissing(Tarea, 7151))).completar())",
            "  })",
            "}"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(WrapperAction, {
  syntax: "para {signature:method_signature} :? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "una tarea es una cosa",
            'trabajo es un servidor web en "https://jobs.test":',
            '\t- para completar una tarea está en "/tareas/{id}/completar"',
            "una tarea:",
            "\t- se guarda en trabajo",
            "para completar una tarea",
            '\timprimir "antes"',
            "\tllamar a trabajo"
          ],
          js: [
            "export class Tarea extends Thing {",
            "  completar(props = {}) {",
            "    return core.steps(this, function* completar() {",
            "      return yield core.callPlace(",
            '        "trabajo",',
            '        "completar",',
            "        this,",
            "        props",
            "      )",
            "    })",
            "  }",
            "",
            "  aroundCompletar(serverCall) {",
            "    return core.steps(this, function* aroundCompletar() {",
            '      core.console.log("antes")',
            "      yield serverCall()",
            "    })",
            "  }",
            "",
            "  static savedIn = {",
            '    place: "trabajo",',
            '    collection: "tareas",',
            '    times: ["created", "modified"]',
            "  }",
            "",
            "  // se guarda en trabajo",
            '  static { this.declareProp("creado", { type: "date", storedAs: "created" }) }',
            '  get creado() { return this.getProp("creado") }',
            '  set creado(value) { this.setProp("creado", value) }',
            "",
            "  // se guarda en trabajo",
            '  static { this.declareProp("modificado", { type: "date", storedAs: "modified" }) }',
            '  get modificado() { return this.getProp("modificado") }',
            '  set modificado(value) { this.setProp("modificado", value) }',
            "}",
            'core.describeAction(Tarea, "completar", { title: "Completar Tarea", callsServer: true, cantBeUndone: "keeps history" })',
            'core.addActionHook(Tarea, "completar", { moment: "around", hook: "aroundCompletar", level: "app" })',
            "export class Trabajo extends Place {}",
            "export const trabajo = core.place(new Trabajo(), {",
            '  name: "trabajo",',
            '  kind: "web server",',
            '  at: "https://jobs.test",',
            '  operations: { completar: "/tareas/{id}/completar" },',
            '  unclearNumbers: ","',
            "})"
          ],
          ts: [
            "export class Tarea extends Thing {",
            "  completar(props: Object = {}) {",
            "    return core.steps(this, function* completar() {",
            '      return yield* core.waitFor(core.callPlace("trabajo", "completar", this, props))',
            "    })",
            "  }",
            "",
            "  aroundCompletar(serverCall: any /* spell: type unknown */): PromiseLike<void> {",
            "    return core.steps(this, function* aroundCompletar() {",
            '      core.console.log("antes")',
            "      yield* core.waitFor(serverCall())",
            "    })",
            "  }",
            "",
            "  static savedIn = {",
            '    place: "trabajo",',
            '    collection: "tareas",',
            '    times: ["created", "modified"]',
            "  }",
            "",
            "  // se guarda en trabajo",
            '  @prop({ type: "date", storedAs: "created" })',
            "  accessor creado!: any /* spell: type unknown */",
            "",
            "  // se guarda en trabajo",
            '  @prop({ type: "date", storedAs: "modified" })',
            "  accessor modificado!: any /* spell: type unknown */",
            "}",
            'core.describeAction(Tarea, "completar", { title: "Completar Tarea", callsServer: true, cantBeUndone: "keeps history" })',
            'core.addActionHook(Tarea, "completar", { moment: "around", hook: "aroundCompletar", level: "app" })',
            "export class Trabajo extends Place {}",
            "export const trabajo = core.place(new Trabajo(), {",
            '  name: "trabajo",',
            '  kind: "web server",',
            '  at: "https://jobs.test",',
            '  operations: { completar: "/tareas/{id}/completar" },',
            '  unclearNumbers: ","',
            "})"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(CallTheServer, { syntax: "llamar (al servidor|a {place:identifier})" })
placesEs.addRule(ErrorIs, { syntax: "el error es {name:text}" })
placesEs.addRule(Nevermind, { syntax: "no importa" })
placesEs.addRule(PassTheError, { syntax: "pasar el error" })
placesEs.addRule(AnyServerCallFails, {
  syntax: "(cuando|si) falla cualquier llamada al servidor (:|,)? {statement_body}?",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "cuando falla cualquier llamada al servidor",
            '\tsi el error es "sin autorizar"',
            '\t\timprimir "inicia sesión"',
            "\tsi no",
            "\t\tno hacer nada"
          ],
          js: [
            "core.addServerFailureStep((error) => {",
            '  if (core.errorIs(error, "not authorized")) core.console.log("inicia sesión")',
            "  else core.doNothing()",
            "})"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(ThingWithId, { syntax: "(el|la) {type:known_type} cuyo identificador es {id:expression}" })
placesEs.addRule(ThingsWithIds, {
  syntax: "(los|las) {type:plural_type} cuyos identificadores son {ids:expression}"
})
placesEs.addRule(EveryThingMatching, {
  syntax: "(cada|todo|toda) {type:known_type} que (coincide|coincida) con {words:expression}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            'museo met es un servidor web en "https://collectionapi.metmuseum.org"',
            '\t- busca en todo con "q"',
            "una obra es una cosa",
            "\t- vive en museo met"
          ].join("\n"),
          "block"
        )
        scope.variables?.add("búsqueda")
      },
      tests: [["cada obra que coincide con búsqueda", 'await core.savedThings(Obra, { search: { "*": búsqueda } })']]
    }
  ]
})
placesEs.addRule(EveryThingMatching, {
  syntax: "((todos|todas) (los|las)?|los|las)? {type:plural_type} que (coinciden|coincidan) con {words:expression}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile(
          [
            'museo met es un servidor web en "https://collectionapi.metmuseum.org"',
            '\t- busca en todo con "q"',
            "una obra es una cosa",
            "\t- vive en museo met"
          ].join("\n"),
          "block"
        )
        scope.variables?.add("búsqueda")
      },
      tests: [
        ["todas las obras que coinciden con búsqueda", 'await core.savedThings(Obra, { search: { "*": búsqueda } })'],
        ["las obras que coinciden con búsqueda", 'await core.savedThings(Obra, { search: { "*": búsqueda } })']
      ]
    }
  ]
})
// the count as in English:  a number, a name holding one, or any number in parentheses
const FIRST_COUNT = "(count:{number}|{parenthesized_expression}|{known_variable})"
placesEs.addRule(FirstFewWhere, {
  syntax: `(los|las) (primeros|primeras) ${FIRST_COUNT} {type:plural_type} (where:donde|que) {inline_expression}?`
})
placesEs.addRule(FirstFewWhere, { syntax: `(los|las) (primeros|primeras) ${FIRST_COUNT} {type:plural_type}` })
placesEs.addRule(NumberOfThingsWhere, {
  syntax: "el número de {type:plural_type} (where:donde|que) {inline_expression}?"
})
placesEs.addRule(
  Wording.specialize({ ruleName: "there_are_how_many", meanings: ["none", "fewer", "more", "at_least", "at_most"] }),
  { syntax: "((fewer:menos de)|(more:más de|mas de)|(at_least:al menos)|(at_most:como mucho|como máximo|como maximo))" }
)
placesEs.addRule(ThereAreThings, { syntax: `${THERE_ARE} (where:donde|que) {inline_expression}?` })
placesEs.addRule(ThereAreThings, { syntax: THERE_ARE })
placesEs.addRule(EveryCollectionIn, {
  syntax: "cada colección en {place:member_words}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile('recetario familiar es un servidor web en "https://api.example.com/v1"', "block")
      },
      tests: [["cada colección en recetario familiar", 'await core.collectionsIn("recetario_familiar")']]
    }
  ]
})
placesEs.addRule(EveryCollectionIn, {
  syntax: "cada colección en {place:member_words} (where:donde|que) {inline_expression}?",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.compile('recetario familiar es un servidor web en "https://api.example.com/v1"', "block")
      },
      tests: [
        [
          'cada colección en recetario familiar donde su nombre es "recetas"',
          'core.filter(await core.collectionsIn("recetario_familiar"), (collection) => collection.name === "recetas")'
        ]
      ]
    }
  ]
})

placesEs.addRule(EveryThingIn, {
  syntax: "cada cosa en {collection:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "colección", datatype: "collection" })
      },
      tests: [["cada cosa en la colección", "await core.savedThings(core.collectionType(colección))"]]
    }
  ]
})

placesEs.addRule(EveryPropertyWhere, {
  syntax: "cada propiedad {word:identifier} en {collection:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "colección", datatype: "collection" })
      },
      tests: [["cada propiedad ordenable en la colección", 'core.propertiesWhere(colección, "sortable")']]
    }
  ]
})

// every property, the hidden ones too, each with its kept values (epic `data-explorer` P10, Q5)
placesEs.addRule(EveryPropertyWhere, {
  syntax: "cada propiedad en {collection:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "colección", datatype: "collection" })
      },
      tests: [["cada propiedad en la colección", "core.propertiesIn(colección)"]]
    }
  ]
})

placesEs.addRule(FirstFewThingsIn, {
  syntax: "las primeras {number} cosas de {collection:operand}",
  tests: [
    {
      compileAs: "expression",
      beforeEach(scope: P.Scope) {
        scope.variables?.add({ name: "colección", datatype: "collection" })
      },
      tests: [
        [
          "las primeras 50 cosas de la colección",
          "await core.savedThings(core.collectionType(colección), { page: { size: 50 } })"
        ]
      ]
    }
  ]
})

// La respuesta de un modelo, a medida que llega (épica `solid-2-final` P35, Q39;  Q43, sus Q1 B y Q2)
placesEs.addRule(AsItComes.specialize({ questionField: "pregunta" }), {
  syntax: "la respuesta (del|de la|de) {place:known_type} (a|al) {question:expression} , a medida que llega",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "modelo es un modelo de anthropic",
            'una "charla" es una cosa',
            '\tsu "pregunta" es texto',
            '\tsu "respuesta" es la respuesta del modelo a la pregunta, a medida que llega'
          ],
          js: [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "anthropic model",',
            '  unclearNumbers: ","',
            "})",
            "export class Charla extends Thing {",
            '  // su "pregunta" es texto',
            '  static { this.declareProp("pregunta", { type: "text" }) }',
            '  get pregunta() { return this.getProp("pregunta") }',
            '  set pregunta(value) { this.setProp("pregunta", value) }',
            "",
            "  get respuesta() {",
            "    return core.answerAsItComes(",
            "      this,",
            '      "la respuesta del modelo a la pregunta, a medida que llega",',
            '      "modelo",',
            '      "say",',
            "      () => this.pregunta",
            "    )",
            "  }",
            "}"
          ],
          ts: [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "anthropic model",',
            '  unclearNumbers: ","',
            "})",
            "export class Charla extends Thing {",
            '  // su "pregunta" es texto',
            '  @prop({ type: "text" })',
            "  accessor pregunta!: string",
            "",
            "  get respuesta() {",
            '    return core.answerAsItComes(this, "la respuesta del modelo a la pregunta, a medida que llega", "modelo", "say", () => this.pregunta)',
            "  }",
            "}"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(AsItComes.specialize({ questionField: "pregunta" }), {
  syntax: "la respuesta (del|de la|de) {place:known_type} , a medida que llega",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "modelo es un modelo de anthropic",
            'una "charla" es una cosa',
            '\tsu "pregunta" es texto',
            '\tsu "respuesta" es la respuesta del modelo, a medida que llega'
          ],
          js: [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "anthropic model",',
            '  unclearNumbers: ","',
            "})",
            "export class Charla extends Thing {",
            '  // su "pregunta" es texto',
            '  static { this.declareProp("pregunta", { type: "text" }) }',
            '  get pregunta() { return this.getProp("pregunta") }',
            '  set pregunta(value) { this.setProp("pregunta", value) }',
            "",
            "  get respuesta() {",
            "    return core.answerAsItComes(",
            "      this,",
            '      "la respuesta del modelo, a medida que llega",',
            '      "modelo",',
            '      "say",',
            "      () => this.pregunta",
            "    )",
            "  }",
            "}"
          ],
          ts: [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "anthropic model",',
            '  unclearNumbers: ","',
            "})",
            "export class Charla extends Thing {",
            '  // su "pregunta" es texto',
            '  @prop({ type: "text" })',
            "  accessor pregunta!: string",
            "",
            "  get respuesta() {",
            '    return core.answerAsItComes(this, "la respuesta del modelo, a medida que llega", "modelo", "say", () => this.pregunta)',
            "  }",
            "}"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(AsItComes.specialize({ questionField: "pregunta", whole: true }), {
  syntax: "la respuesta (del|de la|de) {place:known_type} (a|al) {question:expression}",
  tests: [
    {
      compileAs: "block",
      tests: [
        {
          input: [
            "modelo es un modelo de anthropic",
            'una "charla" es una cosa',
            '\tsu "pregunta" es texto',
            '\tsu "respuesta" es la respuesta del modelo a la pregunta'
          ],
          js: [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "anthropic model",',
            '  unclearNumbers: ","',
            "})",
            "export class Charla extends Thing {",
            '  // su "pregunta" es texto',
            '  static { this.declareProp("pregunta", { type: "text" }) }',
            '  get pregunta() { return this.getProp("pregunta") }',
            '  set pregunta(value) { this.setProp("pregunta", value) }',
            "",
            "  get respuesta() {",
            "    return core.answerAsItComes(",
            "      this,",
            '      "la respuesta del modelo a la pregunta",',
            '      "modelo",',
            '      "say",',
            "      () => this.pregunta,",
            "      true",
            "    )",
            "  }",
            "}"
          ],
          ts: [
            "export class Modelo extends Place {}",
            "export const modelo = core.place(new Modelo(), {",
            '  name: "modelo",',
            '  kind: "anthropic model",',
            '  unclearNumbers: ","',
            "})",
            "export class Charla extends Thing {",
            '  // su "pregunta" es texto',
            '  @prop({ type: "text" })',
            "  accessor pregunta!: string",
            "",
            "  get respuesta() {",
            '    return core.answerAsItComes(this, "la respuesta del modelo a la pregunta", "modelo", "say", () => this.pregunta, true)',
            "  }",
            "}"
          ]
        }
      ]
    }
  ]
})
placesEs.addRule(AsItComes.specialize({ questionField: "pregunta", whole: true }), {
  syntax: "la respuesta (del|de la|de) {place:known_type}"
})
placesEs.addRule(AskModel, { syntax: "preguntar (al|a la|a) {place:known_type} {question:expression}" })
// el total que tiene el lugar de una lista, de la misma lectura (ingest I58):  antes de la suma, que empieza igual
placesEs.addRule(PlaceTotal, {
  syntax: "el total de {property:member_words}",
  tests: [
    {
      compileAs: "block",
      tests: [
        [
          'un "estante" es una cosa:\n\tsus "libros encontrados" es una lista de texto\n\tsu "total guardado" es el total de libros encontrados',
          [
            "export class Estante extends Thing {",
            '  // sus "libros encontrados" es una lista de texto',
            '  static { this.declareProp("librosEncontrados", { itemType: "text", init: () => new List({ instanceType: "text" }) }) }',
            '  get librosEncontrados() { return this.getProp("librosEncontrados") }',
            '  set librosEncontrados(value) { this.setProp("librosEncontrados", value) }',
            "",
            "  get totalGuardado() {",
            "    return core.placeTotalOf(this.librosEncontrados)",
            "  }",
            "}"
          ],
          [
            "export class Estante extends Thing {",
            '  // sus "libros encontrados" es una lista de texto',
            '  @prop({ itemType: "text", init: () => new List<string>({ instanceType: "text" }) })',
            "  accessor librosEncontrados!: List<string>",
            "",
            "  get totalGuardado() {",
            "    return core.placeTotalOf(this.librosEncontrados)",
            "  }",
            "}"
          ]
        ]
      ]
    }
  ]
})
// el despliegue que eligió esta ejecución, por su nombre (ingest I47)
placesEs.addRule(TheDeployment, {
  syntax: "el despliegue",
  tests: [{ compileAs: "expression", tests: [["el despliegue", "core.deployment()"]] }]
})
placesEs.addRule(TotalOf, {
  syntax: "(el total|la suma) de {list:operand}",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["el total de [1, 2]", "core.totalOf([1, 2])"],
        ["la suma de [1, 2]", "core.totalOf([1, 2])"]
      ]
    }
  ]
})

placesEs.addRule(WhereField, { syntax: `${THE} {property:member_words}` })
// Before its plain self:  the same words, in a `where`, are the thing's field
placesEs.addRule(TheyAre, {
  syntax: "{operator:are_or_are_not} {expression:where_field}"
})
// `la persona no es el cocinero`, by the word every comparison reads:  as English does (epic `language`, Q15)
placesEs.addRule(TheyAre, { syntax: "{operator:is_or_is_not} {expression:where_field}" })
placesEs.addRule(TheyAre, { syntax: "{operator:are_or_are_not} {expression:operand}" })
placesEs.addRule(CurrentPerson, {
  syntax: "(esa persona|la persona)",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["esa persona", "core.currentPerson()"],
        ["la persona", "core.currentPerson()"]
      ]
    }
  ]
})
placesEs.addRule(SignInMenu, {
  syntax: "el menú de acceso",
  tests: [{ compileAs: "expression", tests: [["el menú de acceso", "core.signInMenu()"]] }]
})
placesEs.addRule(TheirField, {
  syntax: `${THE} {field:member_words} de esa persona`,
  tests: [{ compileAs: "expression", tests: [["el nombre de esa persona", "core.currentPerson().name"]] }]
})
placesEs.addRule(PeopleHere, {
  syntax: "(todos los presentes|las personas presentes)",
  tests: [
    {
      compileAs: "expression",
      tests: [
        ["las personas presentes", "core.peopleHere()"],
        ["todos los presentes", "core.peopleHere()"]
      ]
    }
  ]
})

placesEs.addRule(LoadThings, { syntax: "(cargar|traer) {value:expression}" })
placesEs.addRule(HelpfulWord, { syntax: "(traer|consultar|unir)" })
placesEs.addRule(HelpfulWord, { syntax: "conectar a" })
