import java.util.*;
import org.json.simple.*;
import org.json.simple.parser.JSONParser;
import org.teavm.jso.JSBody;
import ch.uzh.ifi.attempto.base.APE;
import ch.uzh.ifi.attempto.acewiki.Backend;
/** The AceWiki engine in the page: set up like Gate.main (no HTTP server), then run Gate.run on each request. */
public class PageMain {
  @JSBody(params = { "s" }, script = "window.gateOut(s);") static native void out(String s);
  @JSBody(script = "return window.gateScript;") static native String script();
  public static void main(String[] args) throws Exception {
    long t0 = System.currentTimeMillis();
    Map<String, String> p = new HashMap<>();
    p.put("context:apetype", "local"); p.put("context:apecommand", "ape.exe");
    p.put("context:datadir", "/data"); p.put("context:logdir", "/logs");
    p.put("ontology", "bigger"); p.put("baseuri", "http://localhost/bigger/");
    p.put("reasoner", "HermiT"); p.put("global_restrictions_policy", "no_chains"); p.put("owl_profile", "OWL2Full");
    // AceWiki loads its engine by class name; this line only tells the compiler that the class is needed
    if (System.currentTimeMillis() < 0) new ch.uzh.ifi.attempto.acewiki.aceowl.ACEOWLEngine();
    shim.Loader.setUp();
    APE.setParameters(p);
    try { Gate.ontology = new Backend(p).getOntology(); }
    catch (Throwable e) { for (Throwable x = e; x != null; x = x.getCause()) out("{\"setupError\":" + JSONValue.toJSONString(String.valueOf(x)) + "}"); throw e; }
    Gate.handler = Gate.ontology.getEngine().getLanguageHandler(Gate.ontology.getEngine().getLanguages()[0]);
    out("{\"ready\":" + (System.currentTimeMillis() - t0) + "}");
    JSONArray reqs = (JSONArray) new JSONParser().parse(script());
    for (Object o : reqs) {
      long t = System.currentTimeMillis(); JSONObject r;
      try { r = Gate.run((JSONObject) o); } catch (Throwable e) { r = new JSONObject(); r.put("error", String.valueOf(e)); StringBuilder st = new StringBuilder(); for (StackTraceElement el : e.getStackTrace()) st.append(el).append(" | "); r.put("stack", st.toString()); }
      r.put("ms", System.currentTimeMillis() - t); out(r.toJSONString());
    }
    out("{\"done\":true}");
  }
}
