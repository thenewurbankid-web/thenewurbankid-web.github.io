package ch.uzh.ifi.attempto.ape;
import org.teavm.jso.JSBody;
/** Stand-in for APELocal (which needs JPL/JNI): builds the same get_ape_results options and runs them in swipl-wasm in the page. */
public class APELocal extends ACEParser {
  private static APELocal instance;
  @JSBody(params = { "options" }, script = "return window.apeQuery(options);")
  private static native String apeQuery(String options);
  public static synchronized APELocal getInstance() { if (instance == null) instance = new APELocal(); return instance; }
  public static synchronized void init(String cmd, boolean b) { getInstance(); }
  public static synchronized void init(String cmd) { getInstance(); }
  public static void init(String a, String b) { getInstance(); }
  public static synchronized boolean isInitialized() { return instance != null; }
  private static String ulex(Lexicon l) { return l == null ? "" : ",ulextext=" + PrologUtils.escape(l.toString()); }
  public synchronized String getSoloOutput(String text, Lexicon lexicon, OutputType t) throws ACEParserException {
    return checkForErrors(apeQuery("[text=" + PrologUtils.escape(text) + ulex(lexicon) + ",solo=" + t.toString().toLowerCase() + getOptions() + "]"));
  }
  public synchronized ACEParserResult getMultiOutput(String text, Lexicon lexicon, OutputType... ts) {
    String outputs = ""; for (OutputType t : ts) outputs += ",c" + t.toString().toLowerCase() + "=on";
    return new ACEParserResult(apeQuery("[text=" + PrologUtils.escape(text) + ulex(lexicon) + outputs + getOptions() + "]"));
  }
  public synchronized void addLexicon(Lexicon l) { throw new UnsupportedOperationException(); }
  public synchronized void addLexiconEntry(LexiconEntry e) { throw new UnsupportedOperationException(); }
  public synchronized void discardLexicon() {}
}
