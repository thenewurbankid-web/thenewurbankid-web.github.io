package ch.uzh.ifi.attempto.ape;
/** Not available in the page (no server): the page uses APELocal on swipl-wasm. */
public class APEWebservice extends ACEParser {
  public APEWebservice(String url) { throw new UnsupportedOperationException("APE web service is not used in the page"); }
  public void setWebserviceUrl(String url) {}
  public String getSoloOutput(String t, Lexicon l, OutputType o) throws ACEParserException { throw new UnsupportedOperationException(); }
  public ACEParserResult getMultiOutput(String t, Lexicon l, OutputType... o) { throw new UnsupportedOperationException(); }
}
