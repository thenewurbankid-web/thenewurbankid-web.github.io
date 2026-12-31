// block: AceWiki in the page
// Page entry for the AceWiki engine built with TeaVM, async turned off.
// It sets up AceWiki and HermiT once, then puts window.gateCall on the page so the page can send a JSON call and get the JSON answer back at once.
import java.util.*;
import org.json.simple.*;
import org.json.simple.parser.JSONParser;
import org.teavm.jso.JSBody;
import org.teavm.jso.JSFunctor;
import org.teavm.jso.JSObject;
import ch.uzh.ifi.attempto.base.APE;
import ch.uzh.ifi.attempto.acewiki.Backend;
/** The AceWiki engine in the page, built WITHOUT async: set up like Gate2.main (no HTTP server), then
 *  window.gateCall(json) runs Gate2.run and gives the answer back at once, as the engine's S.ace(...) expects. */
public class PageMain {
  @JSFunctor public interface GateCall extends JSObject { String call(String json); }
  @JSBody(params = { "f" }, script = "window.gateCall = f;") static native void export(GateCall f);
  @JSBody(params = { "s" }, script = "window.gateOut && window.gateOut(s);") static native void out(String s);
  // sets up the engine, exports gateCall, and reports how long getting ready took
  public static void main(String[] args) throws Exception {
    long t0 = System.currentTimeMillis();
    Map<String, String> p = new HashMap<>();
    p.put("context:apetype", "local"); p.put("context:apecommand", "ape.exe");
    p.put("context:datadir", "/data"); p.put("context:logdir", "/logs");
    p.put("ontology", "bigger"); p.put("baseuri", "http://localhost/bigger/");
    p.put("reasoner", "HermiT"); p.put("global_restrictions_policy", "no_chains"); p.put("owl_profile", "OWL2Full");
    if (System.currentTimeMillis() < 0) new ch.uzh.ifi.attempto.acewiki.aceowl.ACEOWLEngine();
    shim.Loader.setUp();
    APE.setParameters(p);
    Gate2.ontology = new Backend(p).getOntology();
    Gate2.handler = Gate2.ontology.getEngine().getLanguageHandler(Gate2.ontology.getEngine().getLanguages()[0]);
    export((json) -> {
      JSONObject r;
      try { r = Gate2.run((JSONObject) new JSONParser().parse(json)); }
      catch (Throwable e) { r = new JSONObject(); r.put("error", String.valueOf(e)); }
      return r.toJSONString();
    });
    out("{\"ready\":" + (System.currentTimeMillis() - t0) + "}");
  }
}
