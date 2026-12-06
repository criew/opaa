package io.opaa.format.file.tabular;

import static java.util.stream.Collectors.toSet;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.opaa.format.DocumentFormatResult;
import io.opaa.format.DocumentFormatRunner;
import io.opaa.format.DocumentFormatSource;
import io.opaa.format.DocumentProperties;
import io.opaa.format.PassthroughMetadataKeysTestSupport;
import io.opaa.format.chunk.ChunkAnchors;
import io.opaa.format.chunk.ChunkMetadataKeys;
import io.opaa.format.chunk.ChunkTable;
import io.opaa.format.file.office.CountingOdfOpener;
import io.opaa.format.file.office.OdfPackage;
import io.opaa.format.shared.HeadingSectionSplitter;
import io.opaa.format.shared.HeadingSectionSplitterFixture;
import io.opaa.format.shared.ParserLimitExceededException;
import io.opaa.format.shared.ParserLimitProperties;
import io.opaa.format.shared.RepeatedContext;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.apache.poi.ooxml.POIXMLProperties;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.ai.document.Document;
import org.xml.sax.helpers.DefaultHandler;

/**
 * The XLSX/CSV/ODS pipeline (the format chapter of the Handbuch): tabular structure - not flattened
 * prose - survives the cut, headers repeat in every chunk, and blatt/tabelle show up as structural
 * context.
 */
class TabularDocumentFormatTest {

  @TempDir Path tempDir;

  private final TabularDocumentFormat pipeline =
      new TabularDocumentFormat(
          new TabularProperties(0, 0, 0, 0), HeadingSectionSplitterFixture.DEFAULT);

  @Test
  void claimsExactlyXlsxCsvAndOds() {
    assertThat(pipeline.handledFormats()).containsExactlyInAnyOrder(".xlsx", ".csv", ".ods");
    assertThat(pipeline.id()).isEqualTo("tabular");
    assertThat(pipeline.version()).isEqualTo((short) 6);
  }

  // --- XLSX ------------------------------------------------------------------------------------

  @Test
  void aSingleSheetProducesOneChunkWithRepeatedHeaderAndSheetContext() throws IOException {
    Path file = tempDir.resolve("gebuehren.xlsx");
    writeWorkbook(
        file,
        sheet("Gebühren", List.of("Leistung", "Betrag"), List.of("Personalausweis", "37,00 EUR")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, file.getFileName().toString()));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    String text = result.chunks().getFirst().getText();
    assertThat(text)
        .contains("Blatt: Gebühren")
        .contains("Tabelle: Gebühren")
        .contains("Leistung | Betrag")
        .contains("Personalausweis | 37,00 EUR");
    assertThat(
            result.chunks().getFirst().getMetadata().get(ChunkMetadataKeys.LOCATION_METADATA_KEY))
        .isEqualTo("Blatt Gebühren · Zeile 2");
    // A key this pipeline actually produced that also belongs to the registry-wide passthrough
    // union must be part of its own declaration - storeChunks copies any union key it finds on a
    // chunk regardless of which pipeline declares it (nested-pipeline attribution), so an
    // undeclared union key here would silently ride along. A key outside the union is irrelevant:
    // storeChunks never copies it, declared or not.
    Set<String> actualKeysInUnion =
        result.chunks().stream()
            .flatMap(c -> c.getMetadata().keySet().stream())
            .filter(PassthroughMetadataKeysTestSupport.REGISTRY_UNION::contains)
            .collect(toSet());
    assertThat(pipeline.passthroughMetadataKeys()).containsAll(actualKeysInUnion);
  }

  @Test
  void multipleSheetsEachProduceTheirOwnChunksWithTheirOwnSheetName() throws IOException {
    Path file = tempDir.resolve("verzeichnis.xlsx");
    writeWorkbook(
        file,
        sheet("Gebühren", List.of("Leistung", "Betrag"), List.of("Ausweis", "37,00 EUR")),
        sheet("Zuständigkeiten", List.of("Name", "Amt"), List.of("Müller", "Bauamt")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "verzeichnis.xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(2);
    assertThat(result.chunks().get(0).getText()).contains("Blatt: Gebühren");
    assertThat(result.chunks().get(1).getText()).contains("Blatt: Zuständigkeiten");
  }

  @Test
  void anEmptySheetAmongOthersContributesNoChunkOfItsOwn() throws IOException {
    Path file = tempDir.resolve("gemischt.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      workbook.createSheet("Leer");
      Sheet data = workbook.createSheet("Daten");
      writeRow(data, 0, "Spalte");
      writeRow(data, 1, "Wert");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gemischt.xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText()).contains("Blatt: Daten");
  }

  @Test
  void aWorkbookWhoseOnlySheetIsEmptyHasNoExtractableText() throws IOException {
    Path file = tempDir.resolve("leer.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      workbook.createSheet("Leer");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "leer.xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.NO_EXTRACTABLE_TEXT);
    assertThat(result.chunks()).isEmpty();
  }

  @Test
  void aSoleRowWithMultipleColumnsIsIndexedAsItsOwnChunkNotDiscardedAsAnEmptyHeader()
      throws IOException {
    // a sheet that never had more than one row has no header/data split
    // to make - the sole row is Nutzdaten (e.g. a one-line summary table), not an empty header,
    // and must not be discarded.
    Path file = tempDir.resolve("eine-zeile.xlsx");
    writeWorkbook(file, sheetHeaderOnly("Blatt1", List.of("Name", "Amt")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "eine-zeile.xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText()).contains("Name | Amt");
  }

  @Test
  void manyRowsAreSplitAcrossChunksOfAtMostFiftyRowsWithTheHeaderRepeated() throws IOException {
    Path file = tempDir.resolve("liste.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      Sheet sheet = workbook.createSheet("Liste");
      writeRow(sheet, 0, "Nr", "Name");
      for (int i = 1; i <= 120; i++) {
        writeRow(sheet, i, String.valueOf(i), "Eintrag " + i);
      }
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "liste.xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    // 120 data rows at <=50 rows per chunk: 3 chunks (50/50/20).
    assertThat(result.chunks()).hasSize(3);
    assertThat(result.chunks()).allMatch(c -> c.getText().contains("Nr | Name"));
    assertThat(result.chunks().getFirst().getText())
        .contains("Eintrag 1")
        .doesNotContain("Eintrag 51");
    assertThat(result.chunks().get(1).getText())
        .contains("Eintrag 51")
        .doesNotContain("Eintrag 101");
    assertThat(result.chunks().get(2).getText()).contains("Eintrag 101").contains("Eintrag 120");
  }

  @Test
  void aFormulaCellRendersItsCachedValueNotTheFormulaText() throws IOException {
    // without setUseCachedValuesForFormulaCells, DataFormatter renders
    // the formula text itself ("100+1140") rather than the value a spreadsheet application shows.
    Path file = tempDir.resolve("formel.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      Sheet sheet = workbook.createSheet("Haushalt");
      writeRow(sheet, 0, "Posten", "Betrag");
      Row dataRow = sheet.createRow(1);
      dataRow.createCell(0).setCellValue("Straßenbau");
      Cell formulaCell = dataRow.createCell(1);
      formulaCell.setCellFormula("100+1140");
      workbook.getCreationHelper().createFormulaEvaluator().evaluateFormulaCell(formulaCell);
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "formel.xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText()).contains("1240").doesNotContain("100+1140");
  }

  @Test
  void xlsxRowsWiderThanTheConfiguredLimitAreTruncatedNotCrashed() throws IOException {
    // the column-width cap applies symmetrically to XLSX, not just ODS.
    TabularDocumentFormat narrowPipeline =
        new TabularDocumentFormat(
            new TabularProperties(3, 0, 0, 0), HeadingSectionSplitterFixture.DEFAULT);
    Path file = tempDir.resolve("breit.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      Sheet sheet = workbook.createSheet("Breit");
      writeRow(sheet, 0, "A", "B", "C", "D", "E");
      writeRow(sheet, 1, "1", "2", "3", "4", "5");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result =
        narrowPipeline.run(DocumentFormatSource.ofFile(file, "breit.xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    String text = result.chunks().getFirst().getText();
    assertThat(text).contains("A | B | C").doesNotContain("D").doesNotContain("E");
  }

  @Test
  void aGenuineXlsxMisnamedCsvIsRoutedByDetectedContentNotByItsName() throws IOException {
    // the pipeline dispatches on the detected extension the registry
    // resolved, not on the (possibly misleading) file name - a real XLSX renamed .csv must still
    // be read as XLSX rather than fed to the CSV parser, which would fail on binary content.
    Path file = tempDir.resolve("bericht.csv");
    writeWorkbook(
        file, sheet("Bericht", List.of("Posten", "Betrag"), List.of("Straßenbau", "1240")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "bericht.csv", ".xlsx"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText()).contains("Blatt: Bericht");
  }

  @Test
  void anOdsMisnamedXlsxIsRoutedByDetectedContentNotByItsName() throws IOException {
    // an ODS renamed .xlsx must not be handed to
    // POI, which cannot open it at all.
    Path file = tempDir.resolve("bericht.xlsx");
    writeOds(file, odsTable("Bericht", odsRow("Posten", "Betrag"), odsRow("Straßenbau", "1240")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "bericht.xlsx", ".ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText()).contains("Blatt: Bericht");
  }

  // regression guard: an XLSX workbook declares title and dates in docProps/core.xml like DOCX
  @Test
  void anXlsxWorkbookDeclaresTitleAndDatesOfItsCoreProperties() throws Exception {
    Path file = tempDir.resolve("tabelle.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      writeRow(workbook.createSheet("Daten"), 0, "Posten", "Betrag");
      POIXMLProperties.CoreProperties core = workbook.getProperties().getCoreProperties();
      core.setTitle("Finanzplanung der Jahre 2025 bis 2028");
      core.setCreated("2024-02-01T09:00:00Z");
      core.setModified("2024-03-15T16:30:00Z");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }
    DocumentFormatSource source = DocumentFormatSource.ofFile(file, "tabelle.xlsx");

    DocumentProperties fromRun = pipeline.run(source).properties();
    DocumentProperties fromBackfill = pipeline.readProperties(source);

    for (DocumentProperties properties : List.of(fromRun, fromBackfill)) {
      assertThat(properties.title()).isEqualTo("Finanzplanung der Jahre 2025 bis 2028");
      assertThat(properties.createdAt()).isEqualTo(LocalDate.of(2024, 2, 1));
      assertThat(properties.modifiedAt()).isEqualTo(LocalDate.of(2024, 3, 15));
    }
  }

  @Test
  void aCsvFileDeclaresNoProperties() throws IOException {
    Path file = tempDir.resolve("tabelle.csv");
    Files.writeString(file, "Posten,Betrag\nStraßenbau,1240\n");

    assertThat(pipeline.readProperties(DocumentFormatSource.ofFile(file, "tabelle.csv")))
        .isEqualTo(DocumentProperties.EMPTY);
  }

  // --- Title rows ------------------------------------------------------------------------------

  @Test
  void aMergedTitleRowAboveTheHeaderBecomesTheTableTitleNotTheColumnHeader() throws IOException {
    Path file = tempDir.resolve("gebuehrenordnung.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      Sheet sheet = workbook.createSheet("Gebühren");
      writeRow(sheet, 0, "Gebührenordnung 2026");
      sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 2));
      writeRow(sheet, 2, "Kennung", "Leistung", "Gebühr");
      writeRow(sheet, 3, "AB-08", "Beglaubigung", "12,00 EUR");
      writeRow(sheet, 4, "AB-09", "Auskunft", "8,00 EUR");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "gebuehrenordnung.xlsx"));

    assertThat(result.chunks()).hasSize(1);
    Document chunk = result.chunks().getFirst();
    assertThat(chunk.getText())
        .startsWith(
            "Blatt: Gebühren · Tabelle: Gebührenordnung 2026\n\nKennung | Leistung | Gebühr\n")
        .contains("AB-08 | Beglaubigung | 12,00 EUR")
        .contains("AB-09 | Auskunft | 8,00 EUR");
    assertThat(chunk.getMetadata().get(ChunkMetadataKeys.LOCATION_METADATA_KEY))
        .isEqualTo("Blatt Gebühren · Zeilen 4–5");
  }

  @Test
  void rowsBelowATitleRowArePaddedToTheHeaderWidthNotTheTitleWidth() throws IOException {
    Path file = tempDir.resolve("gebuehrenordnung.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      Sheet sheet = workbook.createSheet("Gebühren");
      writeRow(sheet, 0, "Gebührenordnung 2026");
      writeRow(sheet, 1, "Kennung", "Leistung", "Gebühr");
      writeRow(sheet, 2, "AB-10", "Prüfung");
      writeRow(sheet, 3, "AB-08", "Beglaubigung", "12,00 EUR");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "gebuehrenordnung.xlsx"));

    assertThat(result.chunks().getFirst().getText()).contains("\nAB-10 | Prüfung | \nAB-08");
  }

  @Test
  void severalTitleRowsAndBlankRowsAboveTheHeaderAllBecomeTheTitle() throws IOException {
    Path file = tempDir.resolve("gebuehren.csv");
    Files.writeString(
        file,
        "Gebührenordnung 2026\n\nStand: 1. Januar;;\n\n"
            + "Kennung;Leistung;Gebühr\nAB-08;Beglaubigung;12,00 EUR\n",
        StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gebuehren.csv"));

    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .startsWith(
            "Tabelle: Gebührenordnung 2026 – Stand: 1. Januar\n\nKennung | Leistung | Gebühr\n")
        .contains("AB-08 | Beglaubigung | 12,00 EUR");
  }

  @Test
  void anOdsTitleRowOverCoveredCellsBecomesTheTableTitle() throws IOException {
    Path file = tempDir.resolve("gebuehren.ods");
    writeOds(
        file,
        odsTable(
            "Gebühren",
            "<table:table-row><table:table-cell table:number-columns-spanned=\"2\">"
                + "<text:p>Gebührenordnung 2026</text:p></table:table-cell>"
                + "<table:covered-table-cell/></table:table-row>",
            odsRow("Kennung", "Gebühr"),
            odsRow("AB-08", "12,00 EUR")));

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gebuehren.ods"));

    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .startsWith("Blatt: Gebühren · Tabelle: Gebührenordnung 2026\n\nKennung | Gebühr\n");
  }

  @Test
  void aTitleAboveAHeaderWithoutDataRowsStaysInTheChunk() throws IOException {
    Path file = tempDir.resolve("leer.csv");
    Files.writeString(file, "Gebührenordnung 2026\nKennung;Leistung;Gebühr\n");

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "leer.csv"));

    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .contains("Tabelle: Gebührenordnung 2026")
        .contains("Kennung | Leistung | Gebühr");
  }

  @Test
  void aSingleColumnTableKeepsItsFirstRowAsTheHeader() throws IOException {
    Path file = tempDir.resolve("kennungen.csv");
    Files.writeString(file, "Kennung\nAB-08\nAB-09\n");

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "kennungen.csv"));

    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .startsWith("Tabelle: kennungen\n\nKennung\nAB-08\nAB-09");
  }

  @Test
  void aSingleCellRowBelowTheHeaderStaysData() throws IOException {
    Path file = tempDir.resolve("liste.csv");
    Files.writeString(file, "Kennung;Leistung\nAB-08;Beglaubigung\nZwischensumme\n");

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "liste.csv"));

    assertThat(result.chunks().getFirst().getText())
        .startsWith("Tabelle: liste\n\nKennung | Leistung\n")
        .contains("Zwischensumme");
  }

  @Test
  void aSemicolonCsvWhoseDataRowsCarryDecimalCommasKeepsTheSemicolon() throws IOException {
    Path file = tempDir.resolve("gebuehren.csv");
    Files.writeString(
        file,
        "Kennung;Leistung;Gebühr\nAB-01;Beglaubigung;12,00;ermäßigt\nAB-02;Auskunft;8,00;voll\n",
        StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gebuehren.csv"));

    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .startsWith("Tabelle: gebuehren\n\nKennung | Leistung | Gebühr\n")
        .contains("AB-01 | Beglaubigung | 12,00 | ermäßigt");
  }

  @Test
  void aOneColumnListWithAnOccasionalSecondCellHasNoTitle() throws IOException {
    Path file = tempDir.resolve("namen.csv");
    Files.writeString(file, "Name;\nAnna;\nBob;\nCarl;Urlaub\n", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "namen.csv"));

    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .startsWith("Tabelle: namen\n\nName")
        .contains("\nAnna")
        .contains("\nBob")
        .contains("Carl | Urlaub");
  }

  @Test
  void singleCellRowsAboveAHeaderThatMostRowsBelowDoNotMatchAreNoTitle() throws IOException {
    Path file = tempDir.resolve("namen.csv");
    Files.writeString(
        file, "Name;\nAnna;\nBob;\nCarl;Urlaub\nDora;\nEmil;\n", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "namen.csv"));

    assertThat(result.chunks().getFirst().getText()).startsWith("Tabelle: namen\n\nName");
  }

  // --- Table extent ----------------------------------------------------------------------------

  @Test
  void everyChunkNamesItsTableAndTheTablesTotalSize() throws IOException {
    Path file = tempDir.resolve("liste.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      Sheet first = workbook.createSheet("Liste");
      writeRow(first, 0, "Nr", "Name");
      for (int i = 1; i <= 120; i++) {
        writeRow(first, i, String.valueOf(i), "Eintrag " + i);
      }
      Sheet second = workbook.createSheet("Kurz");
      writeRow(second, 0, "Kennung", "Gebühr");
      writeRow(second, 1, "AB-08", "12,00 EUR");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "liste.xlsx"));

    List<Document> list = result.chunks().subList(0, 3);
    Document shortTable = result.chunks().get(3);
    int listCharacters = list.stream().mapToInt(c -> c.getText().length()).sum();
    assertThat(list)
        .allSatisfy(
            c ->
                assertThat(ChunkTable.of(c.getMetadata()))
                    .contains(new ChunkTable(1, listCharacters)));
    assertThat(ChunkTable.of(shortTable.getMetadata()))
        .contains(new ChunkTable(2, shortTable.getText().length()));
    assertThat(pipeline.passthroughMetadataKeys()).contains(ChunkMetadataKeys.TABLE_METADATA_KEY);
  }

  private static void writeRow(Sheet sheet, int rowIndex, String... values) {
    Row row = sheet.createRow(rowIndex);
    for (int i = 0; i < values.length; i++) {
      row.createCell(i).setCellValue(values[i]);
    }
  }

  private record SheetFixture(String name, List<String> header, List<String> row) {}

  private static SheetFixture sheet(String name, List<String> header, List<String> row) {
    return new SheetFixture(name, header, row);
  }

  private static SheetFixture sheetHeaderOnly(String name, List<String> header) {
    return new SheetFixture(name, header, null);
  }

  private static void writeWorkbook(Path file, SheetFixture... sheets) throws IOException {
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      for (SheetFixture fixture : sheets) {
        Sheet sheet = workbook.createSheet(fixture.name());
        writeRow(sheet, 0, fixture.header().toArray(new String[0]));
        if (fixture.row() != null) {
          writeRow(sheet, 1, fixture.row().toArray(new String[0]));
        }
      }
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }
  }

  // --- CSV -------------------------------------------------------------------------------------

  @Test
  void aCommaDelimitedCsvProducesOneChunkWithRepeatedHeaderAndTableContext() throws IOException {
    Path file = tempDir.resolve("gebuehren.csv");
    Files.writeString(file, "Leistung,Betrag\nPersonalausweis,37 EUR\n", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gebuehren.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .contains("Tabelle: gebuehren")
        .contains("Leistung | Betrag")
        .contains("Personalausweis | 37 EUR")
        .doesNotContain("Blatt:");
  }

  @Test
  void aSemicolonDelimitedCsvIsDetectedAndParsedCorrectly() throws IOException {
    Path file = tempDir.resolve("zustaendigkeiten.csv");
    Files.writeString(
        file, "Name;Amt\nMüller;Bauamt\nSchmidt;Ordnungsamt\n", StandardCharsets.UTF_8);

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "zustaendigkeiten.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    String text = result.chunks().getFirst().getText();
    assertThat(text)
        .contains("Name | Amt")
        .contains("Müller | Bauamt")
        .contains("Schmidt | Ordnungsamt");
  }

  @Test
  void aTabDelimitedCsvIsDetectedAndParsedCorrectly() throws IOException {
    Path file = tempDir.resolve("haushalt.csv");
    Files.writeString(file, "Posten\tBetrag\nStraßenbau\t120000\n", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "haushalt.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText())
        .contains("Posten | Betrag")
        .contains("Straßenbau | 120000");
  }

  @Test
  void aWindowsCp1252EncodedCsvIsDecodedCorrectly() throws IOException {
    // German Excel's own default CSV export encoding - not valid UTF-8
    // for any text containing an umlaut or the Euro sign.
    Path file = tempDir.resolve("strassen.csv");
    byte[] bytes = "Name;Straße\nMüller;Königsallee\n".getBytes(Charset.forName("windows-1252"));
    Files.write(file, bytes);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "strassen.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText())
        .contains("Name | Straße")
        .contains("Müller | Königsallee");
  }

  @Test
  void aUtf8CsvWithALeadingByteOrderMarkStripsIt() throws IOException {
    Path file = tempDir.resolve("bom.csv");
    byte[] bom = {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};
    byte[] content = "Name,Amt\nMüller,Bauamt\n".getBytes(StandardCharsets.UTF_8);
    byte[] withBom = new byte[bom.length + content.length];
    System.arraycopy(bom, 0, withBom, 0, bom.length);
    System.arraycopy(content, 0, withBom, bom.length, content.length);
    Files.write(file, withBom);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "bom.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    String text = result.chunks().getFirst().getText();
    assertThat(text).contains("Name | Amt").doesNotContain("﻿");
    // The BOM must not survive as a stray character glued to the first header cell.
    assertThat(text).doesNotContain("﻿Name");
  }

  @Test
  void aQuotedFieldContainingAnotherDelimiterDoesNotConfuseDetection() throws IOException {
    // raw character counting ties (one comma, one semicolon) and
    // always resolve ties to comma - splitting the quoted field and failing the row. The real
    // delimiter (semicolon) must win because it is the one that actually produces columns once
    // quoting is respected.
    Path file = tempDir.resolve("gequotet.csv");
    Files.writeString(
        file, "\"Leistung, allgemein\";Betrag\n\"Ausstellung\";37 EUR\n", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gequotet.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText())
        .contains("Leistung, allgemein | Betrag")
        .contains("Ausstellung | 37 EUR");
  }

  @Test
  void anEmptyCsvHasNoExtractableText() throws IOException {
    Path file = tempDir.resolve("leer.csv");
    Files.writeString(file, "", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "leer.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.NO_EXTRACTABLE_TEXT);
  }

  @Test
  void aSoleCsvRowWithMultipleColumnsIsIndexedAsItsOwnChunkNotDiscardedAsAnEmptyHeader()
      throws IOException {
    Path file = tempDir.resolve("eine-zeile.csv");
    Files.writeString(file, "Name,Amt\n", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "eine-zeile.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText()).contains("Name | Amt");
  }

  @Test
  void manyCsvRowsAreSplitAcrossChunksOfAtMostFiftyRowsWithTheHeaderRepeated() throws IOException {
    StringBuilder csv = new StringBuilder("Nr,Name\n");
    for (int i = 1; i <= 120; i++) {
      csv.append(i).append(",Eintrag ").append(i).append('\n');
    }
    Path file = tempDir.resolve("liste.csv");
    Files.writeString(file, csv.toString(), StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "liste.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(3);
    assertThat(result.chunks()).allMatch(c -> c.getText().contains("Nr | Name"));
  }

  @Test
  void aSingleGiantRowBecomesItsOwnChunkInsteadOfBeingSplitOrDropped() throws IOException {
    // Fills the chunk almost alone, so the following row cannot join it.
    String hugeValue = "x".repeat(3_950);
    Path file = tempDir.resolve("riesenzeile.csv");
    Files.writeString(
        file, "Spalte1,Spalte2\n" + hugeValue + ",normal\nzweite,zeile\n", StandardCharsets.UTF_8);

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "riesenzeile.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    // The giant row alone exceeds the char budget and gets its own chunk; the normal row that
    // follows starts a fresh one rather than being appended to an already-oversized chunk.
    assertThat(result.chunks()).hasSize(2);
    assertThat(result.chunks().getFirst().getText()).contains(hugeValue);
    assertThat(result.chunks().get(1).getText()).contains("zweite | zeile");
  }

  @Test
  void everyPartOfASplitRowRepeatsTheContextLineAndTheHeaderRow() throws IOException {
    // formate/tabular.md: every chunk opens with the context line and the header row, so a search
    // for a column name also hits the later parts.
    Path file = tempDir.resolve("riesig.csv");
    Files.writeString(
        file,
        "Spalte1,Spalte2\n" + "Wert ".repeat(3_000) + ",Zeilenende\n",
        StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "riesig.csv"));

    assertThat(result.chunks())
        .hasSizeGreaterThan(1)
        .allSatisfy(
            chunk -> {
              assertThat(chunk.getText()).startsWith("Tabelle: riesig\n\nSpalte1 | Spalte2\n");
              assertThat(chunk.getText().length())
                  .isLessThanOrEqualTo(HeadingSectionSplitter.DEFAULT_SOFT_CHUNK_CHAR_LIMIT);
            });
  }

  @Test
  void rowGroupsStayWithinTheTargetSizeOfTheEmbeddingStep() throws IOException {
    // A row group closes at the shared target size, so a dense table chunk fits small embedding
    // context windows instead of being cut off silently by the model.
    StringBuilder csv = new StringBuilder("Nr,Beschreibung\n");
    for (int i = 1; i <= 40; i++) {
      csv.append(i)
          .append(',')
          .append("Eintrag mit laengerer Beschreibung ".repeat(3))
          .append('\n');
    }
    Path file = tempDir.resolve("dicht.csv");
    Files.writeString(file, csv.toString(), StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "dicht.csv"));

    assertThat(result.chunks())
        .hasSizeGreaterThan(1)
        .allSatisfy(
            chunk -> {
              assertThat(chunk.getText()).contains("Nr | Beschreibung");
              assertThat(chunk.getText().length())
                  .isLessThanOrEqualTo(HeadingSectionSplitter.DEFAULT_SOFT_CHUNK_CHAR_LIMIT);
            });
  }

  @Test
  void rowsOfATableWhoseHeaderAloneExceedsTheTargetSizeAreStillGrouped() throws IOException {
    // regression guard for #2331: with context and header line beyond the target size, every
    // data row became a chunk of its own that repeated the whole header line.
    StringBuilder csv = new StringBuilder();
    for (int c = 1; c <= 140; c++) {
      csv.append(c == 1 ? "" : ",").append(String.format("Erhebungsmerkmal Nummer %03d", c));
    }
    csv.append('\n');
    for (int r = 1; r <= 20; r++) {
      csv.append("Amt ").append(r).append(",").append(r * 12).append(",".repeat(138)).append('\n');
    }
    Path file = tempDir.resolve("breit.csv");
    Files.writeString(file, csv.toString(), StandardCharsets.UTF_8);
    String headerLine = csv.substring(0, csv.indexOf("\n")).replace(",", " | ");
    assertThat(headerLine.length())
        .isGreaterThan(HeadingSectionSplitter.DEFAULT_SOFT_CHUNK_CHAR_LIMIT);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "breit.csv"));

    // the header line, too long to repeat in full, is indexed once in chunks of its own
    List<Document> rowGroups = rowGroups(result);
    assertThat(String.join("", headerChunkTexts(result))).contains("Erhebungsmerkmal Nummer 140");
    assertThat(rowGroups)
        .hasSizeLessThanOrEqualTo(5)
        .allSatisfy(
            chunk -> {
              // context and header line are cut to half the target size
              assertThat(chunk.getText())
                  .startsWith(
                      RepeatedContext.cut(
                              "Tabelle: breit\n\n" + headerLine,
                              HeadingSectionSplitterFixture.DEFAULT.contextLimit())
                          + "\n");
              assertThat(chunk.getText().length())
                  .isLessThanOrEqualTo(HeadingSectionSplitter.HARD_CHUNK_CHAR_LIMIT);
            });
    for (int r = 1; r <= 20; r++) {
      String row = "Amt " + r + " | " + (r * 12) + " |";
      assertThat(result.chunks().stream().filter(c -> c.getText().contains(row)).count())
          .as(row)
          .isEqualTo(1);
    }
    var anchor = ChunkAnchors.read(rowGroups.getFirst().getMetadata());
    assertThat(anchor.rowFrom()).isEqualTo(2L);
    assertThat(anchor.rowTo()).isGreaterThan(2L);
    assertThat(rowGroups.getFirst().getMetadata())
        .containsEntry(ChunkMetadataKeys.LOCATION_METADATA_KEY, "Zeilen 2–" + anchor.rowTo());
  }

  @Test
  void everyChunkOfATableWhoseHeaderNearlyFillsTheHardLimitStillOpensWithContextAndHeader()
      throws IOException {
    // With context and header line beyond 6,000 characters, a row group must stay within the hard
    // limit and its second part keep both lines.
    StringBuilder csv = new StringBuilder();
    for (int c = 1; c <= 155; c++) {
      csv.append(c == 1 ? "" : ",")
          .append(String.format("Erhebungsmerkmal der Statistik Nummer %03d", c));
    }
    csv.append('\n');
    for (int r = 1; r <= 20; r++) {
      csv.append("Amt ").append(r).append(",").append(r * 12).append(",".repeat(153)).append('\n');
    }
    csv.append("Amt 21,").append("Wert ".repeat(600)).append("Zeilenende").append(",".repeat(153));
    csv.append('\n');
    Path file = tempDir.resolve("sehrbreit.csv");
    Files.writeString(file, csv.toString(), StandardCharsets.UTF_8);
    String opening =
        "Tabelle: sehrbreit\n\n" + csv.substring(0, csv.indexOf("\n")).replace(",", " | ");
    assertThat(opening.length()).isBetween(6_500, 7_500);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "sehrbreit.csv"));

    assertThat(String.join("", headerChunkTexts(result)))
        .contains("Erhebungsmerkmal der Statistik Nummer 155");
    assertThat(rowGroups(result))
        .allSatisfy(
            chunk -> {
              assertThat(chunk.getText())
                  .startsWith(
                      RepeatedContext.cut(
                              opening, HeadingSectionSplitterFixture.DEFAULT.contextLimit())
                          + "\n");
              assertThat(chunk.getText().length())
                  .isLessThanOrEqualTo(HeadingSectionSplitter.HARD_CHUNK_CHAR_LIMIT);
            });
    for (int r = 1; r <= 20; r++) {
      String row = "Amt " + r + " | " + (r * 12) + " |";
      assertThat(result.chunks().stream().filter(c -> c.getText().contains(row)).count())
          .as(row)
          .isEqualTo(1);
    }
    assertThat(result.chunks()).anySatisfy(c -> assertThat(c.getText()).contains("Zeilenende"));
  }

  @Test
  void aRowExceedingTheHardCharacterCeilingIsSplitIntoSeveralChunksWithoutLoss()
      throws IOException {
    // The target size alone does not bound a single, giant row - the hard ceiling splits it, so
    // the embedding model never receives it whole and its end still reaches the index.
    String hugeValue = "x".repeat(30_000);
    Path file = tempDir.resolve("riesig.csv");
    Files.writeString(
        file, "Spalte1,Spalte2\n" + hugeValue + ",Zeilenende\n", StandardCharsets.UTF_8);

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "riesig.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks())
        .hasSizeGreaterThan(1)
        .allSatisfy(
            chunk -> {
              assertThat(chunk.getText().length())
                  .isLessThanOrEqualTo(HeadingSectionSplitter.HARD_CHUNK_CHAR_LIMIT);
              assertThat(chunk.getText()).doesNotContain("gekürzt");
              assertThat(chunk.getMetadata().get(ChunkMetadataKeys.LOCATION_METADATA_KEY))
                  .isEqualTo("Zeile 2");
            });
    String joined = String.join("", result.chunks().stream().map(c -> c.getText()).toList());
    assertThat(joined.chars().filter(c -> c == 'x').count()).isEqualTo(30_000);
    assertThat(result.chunks().getLast().getText()).endsWith("Zeilenende");
  }

  @Test
  void extractedTextWithoutAFileIsParsedAsCsvToo() {
    DocumentFormatResult result =
        pipeline.run(
            DocumentFormatSource.ofExtractedText("Name,Amt\nMüller,Bauamt\n", "export.csv"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText()).contains("Müller | Bauamt");
  }

  // --- ODS (POI does not read OpenDocument, see readOds) --------------------

  /** An ODS ingest opens the ZIP package exactly once, through the shared ODF reader. */
  @Test
  void anOdsRunOpensThePackageExactlyOnce() throws IOException {
    CountingOdfOpener opener = new CountingOdfOpener();
    TabularDocumentFormat counting =
        new TabularDocumentFormat(
            new TabularProperties(0, 0, 0, 0), HeadingSectionSplitterFixture.DEFAULT, opener);
    Path file = tempDir.resolve("einmal.ods");
    writeOds(file, odsTable("Gebühren", odsRow("Leistung", "Betrag"), odsRow("Ausweis", "37")));

    DocumentFormatResult result = counting.run(DocumentFormatSource.ofFile(file, "einmal.ods"));

    assertThat(opener.opens).hasValue(1);
    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
  }

  @Test
  void aSingleOdsSheetProducesOneChunkWithRepeatedHeaderAndSheetContext() throws IOException {
    Path file = tempDir.resolve("gebuehren.ods");
    writeOds(
        file,
        odsTable("Gebühren", odsRow("Leistung", "Betrag"), odsRow("Personalausweis", "37,00 EUR")));

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gebuehren.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText())
        .contains("Blatt: Gebühren")
        .contains("Tabelle: Gebühren")
        .contains("Leistung | Betrag")
        .contains("Personalausweis | 37,00 EUR");
    assertThat(
            result.chunks().getFirst().getMetadata().get(ChunkMetadataKeys.LOCATION_METADATA_KEY))
        .isEqualTo("Blatt Gebühren · Zeile 2");
  }

  @Test
  void multipleOdsSheetsEachProduceTheirOwnChunksWithTheirOwnSheetName() throws IOException {
    Path file = tempDir.resolve("verzeichnis.ods");
    writeOds(
        file,
        odsTable("Gebühren", odsRow("Leistung", "Betrag"), odsRow("Ausweis", "37,00 EUR"))
            + odsTable("Zuständigkeiten", odsRow("Name", "Amt"), odsRow("Müller", "Bauamt")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "verzeichnis.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(2);
    assertThat(result.chunks().get(0).getText()).contains("Blatt: Gebühren");
    assertThat(result.chunks().get(1).getText()).contains("Blatt: Zuständigkeiten");
  }

  @Test
  void anEmptyOdsSheetAmongOthersContributesNoChunkOfItsOwn() throws IOException {
    Path file = tempDir.resolve("gemischt.ods");
    writeOds(file, odsTable("Leer") + odsTable("Daten", odsRow("Spalte"), odsRow("Wert")));

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "gemischt.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText()).contains("Blatt: Daten");
  }

  @Test
  void anOdsSpreadsheetWhoseOnlySheetIsEmptyHasNoExtractableText() throws IOException {
    Path file = tempDir.resolve("leer.ods");
    writeOds(file, odsTable("Leer"));

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "leer.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.NO_EXTRACTABLE_TEXT);
  }

  @Test
  void aSoleOdsRowWithMultipleColumnsIsIndexedAsItsOwnChunkNotDiscardedAsAnEmptyHeader()
      throws IOException {
    Path file = tempDir.resolve("eine-zeile.ods");
    writeOds(file, odsTable("Blatt1", odsRow("Name", "Amt")));

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "eine-zeile.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    assertThat(result.chunks().getFirst().getText()).contains("Name | Amt");
  }

  @Test
  void aCoveredTableCellFromAMergedRegionIsTreatedAsBlankRatherThanCrashing() throws IOException {
    Path file = tempDir.resolve("verbunden.ods");
    writeOds(
        file,
        odsTable(
            "Blatt1",
            odsRow("Name", "Amt"),
            "<table:table-row>"
                + "<table:table-cell office:value-type=\"string\"><text:p>Müller</text:p>"
                + "</table:table-cell>"
                + "<table:covered-table-cell/>"
                + "</table:table-row>"));

    DocumentFormatResult result = pipeline.run(DocumentFormatSource.ofFile(file, "verbunden.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks().getFirst().getText()).contains("Müller |");
  }

  @Test
  void aHugeTrailingColumnRepeatIsCappedRatherThanBallooningTheChunk() throws IOException {
    // ODF exporters routinely pad a row to the sheet's full width (e.g. 16384) with a single
    // repeated blank cell - the "Riesenzeile" guard for ODS, see MAX_CELL_REPEAT/MAX_ROW_COLUMNS.
    Path file = tempDir.resolve("riesenspalte.ods");
    String headerRowWithTrailingRepeat =
        "<table:table-row>"
            + "<table:table-cell office:value-type=\"string\"><text:p>Name</text:p></table:table-cell>"
            + "<table:table-cell office:value-type=\"string\"><text:p>Amt</text:p></table:table-cell>"
            + "<table:table-cell table:number-columns-repeated=\"16384\"/>"
            + "</table:table-row>";
    writeOds(file, odsTable("Blatt1", headerRowWithTrailingRepeat, odsRow("Müller", "Bauamt")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "riesenspalte.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    // Capped at 200 columns per row rather than 16384 - a bounded, not unboundedly large, chunk.
    assertThat(result.chunks().getFirst().getText()).hasSizeLessThan(5_000);
  }

  @Test
  void anOdsContentXmlWithADoctypeIsRejectedRatherThanResolvingExternalEntities()
      throws IOException {
    // XXE hardening: content.xml comes from an uploaded/indexed file, never trusted input.
    Path file = tempDir.resolve("xxe.ods");
    String maliciousContent =
        "<?xml version=\"1.0\"?>"
            + "<!DOCTYPE office:document-content [<!ENTITY xxe SYSTEM \"file:///etc/passwd\">]>"
            + "<office:document-content"
            + " xmlns:office=\"urn:oasis:names:tc:opendocument:xmlns:office:1.0\""
            + " xmlns:table=\"urn:oasis:names:tc:opendocument:xmlns:table:1.0\""
            + " xmlns:text=\"urn:oasis:names:tc:opendocument:xmlns:text:1.0\">"
            + "<office:body><office:spreadsheet>"
            + odsTable("Blatt1", odsRow("Name", "&xxe;"))
            + "</office:spreadsheet></office:body></office:document-content>";
    try (var out = new ZipOutputStream(Files.newOutputStream(file))) {
      out.putNextEntry(new ZipEntry("content.xml"));
      out.write(maliciousContent.getBytes(StandardCharsets.UTF_8));
      out.closeEntry();
    }

    DocumentFormatResult result =
        DocumentFormatRunner.run(pipeline, DocumentFormatSource.ofFile(file, "xxe.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.PARSE_FAILED);
  }

  @Test
  void aZipWithoutAContentXmlEntryIsAParseFailure() throws IOException {
    // mirrors OdtDocumentFormatTest/OdpDocumentFormatTest's identical
    // case - not a genuine ODF ZIP, the same "could not be parsed" failure as a corrupt ZIP, not
    // the "parsed, but empty" NO_EXTRACTABLE_TEXT a well-formed empty spreadsheet gets below.
    Path file = tempDir.resolve("ohne-content-xml.ods");
    try (var out = new ZipOutputStream(Files.newOutputStream(file))) {
      out.putNextEntry(new ZipEntry("mimetype"));
      out.write("application/vnd.oasis.opendocument.spreadsheet".getBytes(StandardCharsets.UTF_8));
      out.closeEntry();
    }

    DocumentFormatResult result =
        DocumentFormatRunner.run(
            pipeline, DocumentFormatSource.ofFile(file, "ohne-content-xml.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.PARSE_FAILED);
  }

  @Test
  void odsRowNumbersAdvanceByTheFullRepeatSpanOfARepeatedBlankRow() throws IOException {
    // table:number-rows-repeated must advance the running row counter
    // by the full repeat span, not by one, so a citation's "Zeile n" is correct for every row
    // after a filler gap.
    Path file = tempDir.resolve("zeilennummern.ods");
    String repeatedBlankRow =
        "<table:table-row table:number-rows-repeated=\"5\"><table:table-cell/></table:table-row>";
    writeOds(
        file,
        odsTable(
            "Blatt1",
            odsRow("Name", "Amt"),
            odsRow("Müller", "Bauamt"),
            repeatedBlankRow,
            odsRow("Schmidt", "Ordnungsamt")));

    DocumentFormatResult result =
        pipeline.run(DocumentFormatSource.ofFile(file, "zeilennummern.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.CHUNKED);
    assertThat(result.chunks()).hasSize(1);
    // Header at row 1, "Müller" at row 2, five blank filler rows (3-7), "Schmidt" at row 8.
    assertThat(
            result.chunks().getFirst().getMetadata().get(ChunkMetadataKeys.LOCATION_METADATA_KEY))
        .isEqualTo("Blatt Blatt1 · Zeilen 2–8");
  }

  @Test
  void anOdsContentXmlExceedingTheByteLimitIsRejectedRatherThanExhaustingMemory()
      throws IOException {
    // the zip-bomb guard on content.xml's decompressed byte stream.
    TabularDocumentFormat tinyLimitPipeline =
        new TabularDocumentFormat(
            new TabularProperties(0, 0, 50, 0), HeadingSectionSplitterFixture.DEFAULT);
    Path file = tempDir.resolve("gross.ods");
    writeOds(file, odsTable("Blatt1", odsRow("Name", "Amt"), odsRow("Müller", "Bauamt")));

    DocumentFormatResult result =
        DocumentFormatRunner.run(tinyLimitPipeline, DocumentFormatSource.ofFile(file, "gross.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.PARSE_FAILED);
  }

  @Test
  void theOdsByteLimitDirectlyThrowsAnIOExceptionNamingWhichLimitWasHit() throws IOException {
    // the pipeline's own catch-all collapses every parse failure into
    // the same NO_CONTENT outcome, so a wrong-reason failure would stay green there. This test
    // goes straight at OdfPackage.parse instead, the one place the byte limit's own message
    // survives.
    Path file = tempDir.resolve("gross-direkt.ods");
    writeOds(file, odsTable("Blatt1", odsRow("Name", "Amt"), odsRow("Müller", "Bauamt")));

    assertThatThrownBy(() -> OdfPackage.parse(file, 50, new DefaultHandler()))
        .isInstanceOf(IOException.class)
        .hasMessageContaining("size limit");
  }

  @Test
  void anOdsSpreadsheetExceedingTheRowLimitIsRejectedRatherThanExhaustingMemory()
      throws IOException {
    // the second, row-count-based zip-bomb guard - a small, repetitive
    // content.xml could stay under the byte limit while still describing too many rows.
    TabularDocumentFormat tinyLimitPipeline =
        new TabularDocumentFormat(
            new TabularProperties(0, 0, 0, 2), HeadingSectionSplitterFixture.DEFAULT);
    Path file = tempDir.resolve("viele-zeilen.ods");
    writeOds(
        file,
        odsTable(
            "Blatt1", odsRow("Name", "Amt"), odsRow("A", "1"), odsRow("B", "2"), odsRow("C", "3")));

    DocumentFormatResult result =
        DocumentFormatRunner.run(
            tinyLimitPipeline, DocumentFormatSource.ofFile(file, "viele-zeilen.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.PARSE_FAILED);
  }

  @Test
  void theOdsRowLimitDirectlyThrowsASaxExceptionNamingWhichLimitWasHit() throws IOException {
    // See theOdsByteLimitDirectlyThrowsAnIOExceptionNamingWhichLimitWasHit's own Javadoc.
    Path file = tempDir.resolve("viele-zeilen-direkt.ods");
    writeOds(
        file,
        odsTable(
            "Blatt1", odsRow("Name", "Amt"), odsRow("A", "1"), odsRow("B", "2"), odsRow("C", "3")));
    TabularDocumentFormat.OdsContentHandler handler =
        new TabularDocumentFormat.OdsContentHandler(1_000, 1_000, 2);

    assertThatThrownBy(() -> OdfPackage.parse(file, 10_485_760L, handler))
        .isInstanceOf(IOException.class)
        .rootCause()
        .hasMessageContaining("row limit");
  }

  @Test
  void anOdsSpreadsheetPastTheTextLimitFailsToParse() throws IOException {
    var limited =
        new TabularDocumentFormat(
            new TabularProperties(0, 0, 0, 0),
            HeadingSectionSplitterFixture.DEFAULT,
            new ParserLimitProperties(8, 0, 0, 0, 0, 0, 0, 0, 0, 0));
    Path file = tempDir.resolve("viel-text.ods");
    writeOds(file, odsTable("Blatt1", odsRow("Name", "Amt"), odsRow("Müller", "Bauamt")));

    DocumentFormatResult result =
        DocumentFormatRunner.run(limited, DocumentFormatSource.ofFile(file, "viel-text.ods"));

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.PARSE_FAILED);
  }

  @Test
  void theOdsTextCharacterBudgetThrowsTheSharedTextLimitException() throws IOException {
    Path file = tempDir.resolve("viel-text-direkt.ods");
    writeOds(file, odsTable("Blatt1", odsRow("Name", "Amt"), odsRow("Müller", "Bauamt")));
    TabularDocumentFormat.OdsContentHandler handler =
        new TabularDocumentFormat.OdsContentHandler(1_000, 1_000, 1_000, 8);

    assertThatThrownBy(() -> OdfPackage.parse(file, 10_485_760L, handler))
        .isInstanceOf(ParserLimitExceededException.class)
        .hasMessage("ODS spreadsheet exceeds the configured text character limit of 8");
  }

  @Test
  void anXlsxWorkbookPastTheTextLimitFailsRowByRowWithTheSharedTextLimitException()
      throws IOException {
    Path file = tempDir.resolve("viel-text.xlsx");
    try (XSSFWorkbook workbook = new XSSFWorkbook()) {
      Sheet data = workbook.createSheet("Blatt1");
      writeRow(data, 0, "Leistung", "Gebühr");
      writeRow(data, 1, "Personalausweis", "37 Euro");
      writeRow(data, 2, "Reisepass", "70 Euro");
      try (var out = Files.newOutputStream(file)) {
        workbook.write(out);
      }
    }
    var limited =
        new TabularDocumentFormat(
            new TabularProperties(0, 0, 0, 0),
            HeadingSectionSplitterFixture.DEFAULT,
            new ParserLimitProperties(20, 0, 0, 0, 0, 0, 0, 0, 0, 0));

    assertThatThrownBy(() -> limited.run(DocumentFormatSource.ofFile(file, "viel-text.xlsx")))
        .isInstanceOf(ParserLimitExceededException.class)
        .hasMessage("XLSX workbook exceeds the configured text character limit of 20");
  }

  private static void writeOds(Path file, String spreadsheetBodyXml) throws IOException {
    String content =
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
            + "<office:document-content"
            + " xmlns:office=\"urn:oasis:names:tc:opendocument:xmlns:office:1.0\""
            + " xmlns:table=\"urn:oasis:names:tc:opendocument:xmlns:table:1.0\""
            + " xmlns:text=\"urn:oasis:names:tc:opendocument:xmlns:text:1.0\">"
            + "<office:body><office:spreadsheet>"
            + spreadsheetBodyXml
            + "</office:spreadsheet></office:body></office:document-content>";
    try (var out = new ZipOutputStream(Files.newOutputStream(file))) {
      out.putNextEntry(new ZipEntry("content.xml"));
      out.write(content.getBytes(StandardCharsets.UTF_8));
      out.closeEntry();
    }
  }

  private static String odsTable(String name, String... rows) {
    StringBuilder xml = new StringBuilder("<table:table table:name=\"").append(name).append("\">");
    for (String row : rows) {
      xml.append(row);
    }
    return xml.append("</table:table>").toString();
  }

  private static String odsRow(String... cellValues) {
    StringBuilder xml = new StringBuilder("<table:table-row>");
    for (String value : cellValues) {
      xml.append("<table:table-cell office:value-type=\"string\"><text:p>")
          .append(value)
          .append("</text:p></table:table-cell>");
    }
    return xml.append("</table:table-row>").toString();
  }

  private static boolean isHeaderChunk(Document chunk) {
    return String.valueOf(chunk.getMetadata().get(ChunkMetadataKeys.LOCATION_METADATA_KEY))
        .startsWith("Kopfzeile");
  }

  private static List<Document> rowGroups(DocumentFormatResult result) {
    return result.chunks().stream().filter(chunk -> !isHeaderChunk(chunk)).toList();
  }

  private static List<String> headerChunkTexts(DocumentFormatResult result) {
    return result.chunks().stream()
        .filter(TabularDocumentFormatTest::isHeaderChunk)
        .map(Document::getText)
        .toList();
  }
}
