package ch.uzh.ifi.attempto.ape;
/** Not available in the page (no server): the page uses APELocal on swipl-wasm. */
public class APESocket extends ACEParser {
  public APESocket(String host, int port) { throw new UnsupportedOperationException("APE socket is not used in the page"); }
  public APESocket(int port) { this(null, port); }
  public String getSoloOutput(String t, Lexicon l, OutputType o) throws ACEParserException { throw new UnsupportedOperationException(); }
  public ACEParserResult getMultiOutput(String t, Lexicon l, OutputType... o) { throw new UnsupportedOperationException(); }
}
