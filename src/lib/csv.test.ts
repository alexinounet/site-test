import { describe, expect, it } from 'vitest'
import { decodeFile, detectDelimiter, extractTransactions, mergeTransactions, parseCsv, readStatement } from './csv'

const load = (text: string) => {
  const statement = readStatement(text)
  return { ...statement, ...extractTransactions(statement, statement.mapping) }
}
const simple = (text: string) => load(text).transactions.map((t) => [t.date, t.label, t.amount])

describe('parseCsv', () => {
  it('gère guillemets, guillemets doublés et retours à la ligne', () => {
    expect(parseCsv('a;"b;c";"d ""e"""\r\n1;"deux\nlignes";3', ';')).toEqual([
      ['a', 'b;c', 'd "e"'],
      ['1', 'deux\nlignes', '3'],
    ])
  })
  it('ignore BOM et lignes vides', () => {
    expect(parseCsv('\uFEFFa,b\n\n1,2\n', ',')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
})

describe('detectDelimiter', () => {
  it('ne confond pas virgule décimale et séparateur', () => {
    expect(detectDelimiter('Date;Libellé;Montant\n01/02/2025;Café;-2,50\n02/02/2025;Pain;-1,20')).toBe(';')
  })
  it('reconnaît virgule, tabulation et barre', () => {
    expect(detectDelimiter('Date,Description,Amount\n2025-02-01,Coffee,-2.50')).toBe(',')
    expect(detectDelimiter('Date\tLibellé\tMontant\n01/02/2025\tCafé\t-2,50')).toBe('\t')
    expect(detectDelimiter('Date|Libellé|Montant\n01/02/2025|Café|-2,50')).toBe('|')
  })
})

describe('decodeFile', () => {
  it('lit l’UTF-8 et le Windows-1252', () => {
    expect(decodeFile(new TextEncoder().encode('Libellé €').buffer as ArrayBuffer)).toBe('Libellé €')
    expect(decodeFile(new Uint8Array([0x4c, 0x69, 0x62, 0x65, 0x6c, 0x6c, 0xe9, 0x80]).buffer)).toBe('Libellé€')
  })
})

describe('import de relevés', () => {
  it('débit / crédit séparés, préambule et ordre décroissant', () => {
    const r = load(
      [
        'Téléchargement du 10/03/2025;',
        'Compte Courant n° 00012345678;',
        'Solde au 10/03/2025;1 520,10 €',
        '',
        'Date;Libellé;Débit euros;Crédit euros;',
        '05/03/2025;"PAIEMENT PAR CARTE\nCARREFOUR 04/03";45,90;;',
        '01/03/2025;VIREMENT SALAIRE;;2 100,00;',
      ].join('\n'),
    )
    expect(r.transactions.map((t) => [t.date, t.label, t.amount])).toEqual([
      ['2025-03-01', 'VIREMENT SALAIRE', 2100],
      ['2025-03-05', 'PAIEMENT PAR CARTE CARREFOUR 04/03', -45.9],
    ])
  })

  it('débit déjà négatif', () => {
    expect(simple('Date;Libellé;Débit;Crédit\n01/03/2025;Loyer;-700,00;\n02/03/2025;Paie;;1 900,00')).toEqual([
      ['2025-03-01', 'Loyer', -700],
      ['2025-03-02', 'Paie', 1900],
    ])
  })

  it('préfère la date d’opération à la date de valeur', () => {
    const { mapping } = load('Date de valeur;Date opération;Libellé;Montant\n03/03/2025;01/03/2025;Café;-2,50')
    expect(mapping.date).toBe(1)
  })

  it('format Revolut : frais, statut et solde', () => {
    const r = load(
      [
        'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance',
        'CARD_PAYMENT,Current,2025-03-01 10:00:00,2025-03-02 08:00:00,Spotify,-11.12,0.00,EUR,COMPLETED,88.88',
        'EXCHANGE,Current,2025-03-03 10:00:00,2025-03-03 10:00:00,Change en CHF,-20.00,0.50,EUR,COMPLETED,68.38',
        'CARD_PAYMENT,Current,2025-03-04 10:00:00,,Uber,-9.00,0.00,EUR,REVERTED,',
      ].join('\n'),
    )
    expect(r.transactions.map((t) => [t.date, t.label, t.amount, t.balance])).toEqual([
      ['2025-03-02', 'Spotify', -11.12, 88.88],
      ['2025-03-03', 'Change en CHF', -20.5, 68.38],
    ])
    expect(r.skipped).toBe(1)
  })

  it('format allemand et format suisse', () => {
    expect(simple('Buchungstag;Verwendungszweck;Betrag\n01.03.2025;Miete;-1.250,00\n02.03.2025;Lohn;3.100,50')).toEqual([
      ['2025-03-01', 'Miete', -1250],
      ['2025-03-02', 'Lohn', 3100.5],
    ])
    const swiss = load("Date;Texte de notification;Débit CHF;Crédit CHF\n01.03.2025;MIGROS LAUSANNE;42.35;\n02.03.2025;SALAIRE;;5'200.00")
    expect(swiss.currency).toBe('CHF')
    expect(swiss.transactions.map((t) => t.amount)).toEqual([-42.35, 5200])
  })

  it('colonne de sens débit / crédit', () => {
    expect(simple('Date;Libellé;Montant;Sens\n01/03/2025;Café;2,50;Débit\n02/03/2025;Paie;1900,00;Crédit').map((t) => t[2])).toEqual([-2.5, 1900])
  })

  it('sans en-tête, y compris avec débit et crédit exclusifs', () => {
    expect(simple('01/03/2025;Café du coin;-2,50\n02/03/2025;Salaire;1 900,00')).toEqual([
      ['2025-03-01', 'Café du coin', -2.5],
      ['2025-03-02', 'Salaire', 1900],
    ])
    expect(simple('01/03/2025;Café du coin;2,50;\n02/03/2025;Salaire;;1 900,00').map((t) => t[2])).toEqual([-2.5, 1900])
  })

  it('relevé de carte sans signe : tout est dépense', () => {
    const r = load('Date;Marchand;Montant\n01/03/2025;Café;2,50\n02/03/2025;Pain;1,20')
    expect(r.assumedExpenses).toBe(true)
    expect(r.transactions.map((t) => t.amount)).toEqual([-2.5, -1.2])
  })

  it('compte les lignes illisibles', () => {
    expect(load('Date;Libellé;Montant\n01/03/2025;Café;-2,50\n02/03/2025;Thé;-3,00\n03/03/2025;Eau;-1,00\nxx;Total;-3,50\n05/03/2025;Pain;-1,00\n06/03/2025;Jus;-1,50').skipped).toBe(1)
  })
})

describe('mergeTransactions', () => {
  const march = load('Date;Libellé;Montant\n01/03/2025;Café;-2,50\n01/03/2025;Café;-2,50\n05/03/2025;Pain;-1,20').transactions
  it('garde deux lignes identiques d’un même relevé', () => expect(march).toHaveLength(3))
  it('ne compte pas deux fois une période déjà importée', () => {
    const overlap = load('Date;Libellé;Montant\n05/03/2025;Pain;-1,20\n09/03/2025;Thé;-3,00').transactions
    const r = mergeTransactions(march, overlap)
    expect([r.transactions.length, r.added, r.already]).toEqual([4, 1, 1])
  })
})
