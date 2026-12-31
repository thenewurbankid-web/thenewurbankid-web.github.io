// Bigger's gate onto AceWiki. A separate file: it changes nothing in AceWiki.
// It calls AceWiki's own classes the same way AceWiki's own editor does
// (PreditorWindow token matching, SentenceEditorHandler, FormPane word saving),
// and serves the verdicts as JSON on 127.0.0.1 only.
import java.io.*;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import com.sun.net.httpserver.*;
import org.json.simple.*;
import org.json.simple.parser.JSONParser;
import ch.uzh.ifi.attempto.base.*;
import ch.uzh.ifi.attempto.acewiki.Backend;
import ch.uzh.ifi.attempto.acewiki.core.*;
import ch.uzh.ifi.attempto.acewiki.aceowl.*;
import ch.uzh.ifi.attempto.ape.*;

// Gate2: Gate plus "forget" (take one stored line back out, the way AceWiki's own editor deletes a sentence),
// so Bigger can find which stored line a new line clashes with. AceWiki itself is unchanged.
public class Gate2 {
  static Ontology ontology;
  static LanguageHandler handler;

  public static void main(String[] args) throws Exception {
    String dataDir = args.length > 0 ? args[0] : "data";
    String name = args.length > 1 ? args[1] : "bigger";
    int port = args.length > 2 ? Integer.parseInt(args[2]) : 9078;
    Map<String, String> p = new HashMap<>();
    p.put("context:apetype", "local");
    p.put("context:apecommand", "ape.exe");
    p.put("context:datadir", dataDir);
    p.put("context:logdir", "logs");
    p.put("ontology", name);
    p.put("baseuri", "http://localhost/bigger/");
    p.put("reasoner", "HermiT");
    p.put("global_restrictions_policy", "no_chains");
    p.put("owl_profile", "OWL2Full");
    APE.setParameters(p);
    ontology = new Backend(p).getOntology();
    handler = ontology.getEngine().getLanguageHandler(ontology.getEngine().getLanguages()[0]);
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
    server.createContext("/gate", Gate2::serve);
    server.start();
    System.out.println("gate ready on 127.0.0.1:" + port);
  }

  static void serve(HttpExchange ex) throws IOException {
    JSONObject out;
    try {
      String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
      JSONObject in = (JSONObject) new JSONParser().parse(body);
      synchronized (ontology) { out = run(in); }
    } catch (Throwable t) {
      out = new JSONObject(); out.put("error", String.valueOf(t));
    }
    byte[] b = out.toJSONString().getBytes(StandardCharsets.UTF_8);
    ex.getResponseHeaders().add("Content-Type", "application/json");
    ex.getResponseHeaders().add("Access-Control-Allow-Origin", "*");
    ex.sendResponseHeaders(200, b.length);
    ex.getResponseBody().write(b); ex.close();
  }

  static JSONObject run(JSONObject in) throws Exception {
    String op = (String) in.get("op");
    if (op.equals("word")) return word((String) in.get("type"), (JSONArray) in.get("forms"));
    if (op.equals("tell")) return tell((String) in.get("line"), false);
    if (op.equals("check")) return tell((String) in.get("line"), true);
    if (op.equals("ask")) return ask((String) in.get("line"));
    if (op.equals("kinds")) return kinds((String) in.get("name"));
    if (op.equals("ape")) return ape((String) in.get("line"));
    if (op.equals("forget")) return forget((String) in.get("line"));
    throw new IllegalArgumentException("unknown op " + op);
  }

  // A new word, saved the way AceWiki's word form saves it (FormPane.saveOrShowError).
  static JSONObject word(String type, JSONArray forms) {
    JSONObject r = new JSONObject();
    OntologyElement el = ontology.getEngine().createOntologyElement(type);
    List<Object> values = new ArrayList<>();
    for (Object f : forms) values.add(f);
    try {
      handler.getLexiconChanger(type).save(el, 0, values, ontology);
      if (el.getOntology() == null) ontology.register(el);
      r.put("verdict", "accepted"); r.put("word", el.getWord());
    } catch (InvalidWordException e) {
      r.put("verdict", "refused"); r.put("doubt", e.getMessage());
    }
    return r;
  }

  // Reads a line token by token with AceWiki's own predictive parser
  // (the same matching as PreditorWindow.handleTokenInput).
  static Object[] read(String line, JSONObject r) {
    TextOperator to = handler.getTextOperator();
    PredictiveParser parser = handler.getPredictiveParser();
    TextContainer tc = new TextContainer(to);
    List<String> tokens = to.splitIntoTokens(line);
    int i = 0;
    while (i < tokens.size()) {
      TextElement best = null; int bestEnd = -1; String text = "";
      for (int j = i; j < tokens.size(); j++) {
        text += (j > i ? " " : "") + tokens.get(j);
        TextElement te = to.createTextElement(text);
        if (te == null || !parser.isPossibleNextToken(te.getOriginalText())) {
          String t = propose(parser, text);
          te = t == null ? null : to.createTextElement(t);
        }
        if (te != null && parser.isPossibleNextToken(te.getOriginalText())) { best = te; bestEnd = j; }
      }
      if (best == null) {
        JSONObject d = new JSONObject();
        d.put("at", i); d.put("word", tokens.get(i));
        d.put("readSoFar", String.join(" ", tokens.subList(0, i)));
        JSONArray kinds = new JSONArray(); JSONArray words = new JSONArray();
        NextTokenOptions o = parser.getNextTokenOptions();
        for (AbstractOption a : o.getAbstractOptions()) if (!kinds.contains(a.getCategoryName())) kinds.add(a.getCategoryName());
        int n = 0;
        for (ConcreteOption c : o.getConcreteOptions()) { if (n++ < 25) words.add(c.getWord()); }
        d.put("expectedKinds", kinds); d.put("expectedWords", words);
        r.put("verdict", "refused"); r.put("doubt", d);
        return null;
      }
      tc.addElement(best); parser.addToken(best.getOriginalText()); i = bestEnd + 1;
    }
    if (!parser.isComplete()) {
      JSONObject d = new JSONObject();
      d.put("at", tokens.size()); d.put("word", ""); d.put("readSoFar", line);
      d.put("reason", "the line is not finished");
      r.put("verdict", "refused"); r.put("doubt", d);
      return null;
    }
    return new Object[] { tc, parser };
  }

  static String propose(PredictiveParser parser, String text) {
    String t = text.toLowerCase().replaceAll("\\s+", "_");
    for (ConcreteOption o : parser.getNextTokenOptions().getConcreteOptions()) {
      if (o.getWord().toLowerCase().replaceAll("\\s+", "_").equals(t)) return o.getWord();
    }
    return null;
  }

  static Article articleFor(TextContainer tc) {
    for (TextElement te : tc.getTextElements())
      if (te instanceof OntologyTextElement) return ((OntologyTextElement) te).getOntologyElement().getArticle();
    return null;
  }

  // tell: the AceWiki editor path (SentenceEditorHandler.assertSentences -> Article.add).
  // check: the same reading and reasoning, then the line is taken back out (nothing kept).
  static JSONObject tell(String line, boolean dryRun) {
    JSONObject r = new JSONObject(); r.put("line", line);
    Object[] read = read(line, r);
    if (read == null) return r;
    TextContainer tc = (TextContainer) read[0];
    Article a = articleFor(tc);
    List<Sentence> ss = ontology.getStatementFactory().extractSentences(handler, tc, (PredictiveParser) read[1], a);
    ss = ontology.getStatementFactory().autodisambiguate(ss);
    JSONArray outs = new JSONArray();
    String verdict = "accepted";
    for (Sentence s : ss) {
      JSONObject so = describe(s);
      SentenceSuggestion sug = handler.getSuggestion(s);
      if (sug != null) so.put("aceWikiSuggestion", sug.getMessage());
      if (s instanceof Question) { so.put("note", "a question: use ask"); outs.add(so); verdict = "question"; continue; }
      try {
        a.add(null, s);
        so.put("integrated", s.isIntegrated());
        so.put("checkedBy", s.isReasonable() ? "AceWiki reasoning (HermiT)" : "valid strict English only");
        if (dryRun) a.remove(s);
      } catch (InconsistencyException e) {
        a.remove(s);
        so.put("integrated", false);
        verdict = "contradiction";
        so.put("doubt", "This line contradicts what is already known.");
      }
      outs.add(so);
    }
    r.put("verdict", verdict); r.put("sentences", outs);
    return r;
  }

  static JSONObject describe(Sentence s) {
    JSONObject so = new JSONObject();
    so.put("text", s.getText("en"));
    so.put("reasonable", s.isReasonable());
    if (s instanceof ACESentence) {
      ACESentence as = (ACESentence) s;
      ACEParserResult pr = as.getParserResult();
      so.put("paraphrase", pr.get(OutputType.PARAPHRASE1));
      so.put("drs", pr.get(OutputType.DRSPP));
      so.put("owl", pr.get(OutputType.OWLFSSPP));
      String m = pr.getMessageContainer().toString();
      if (m.length() > 0) so.put("apeMessages", m);
    }
    return so;
  }

  static JSONObject ask(String line) {
    JSONObject r = new JSONObject(); r.put("line", line);
    Object[] read = read(line, r);
    if (read == null) return r;
    TextContainer tc = (TextContainer) read[0];
    List<Sentence> ss = ontology.getStatementFactory().extractSentences(handler, tc, (PredictiveParser) read[1], articleFor(tc));
    ss = ontology.getStatementFactory().autodisambiguate(ss);
    JSONArray outs = new JSONArray();
    for (Sentence s : ss) {
      JSONObject so = describe(s);
      if (s instanceof Question) {
        JSONArray ans = new JSONArray();
        List<AnswerElement> l = ontology.getReasoner().getAnswer((Question) s);
        if (l == null) so.put("answers", null);
        else { for (AnswerElement e : l) ans.add(e.getWord()); so.put("answers", ans); }
      } else so.put("note", "not a question");
      outs.add(so);
    }
    r.put("verdict", "read"); r.put("sentences", outs);
    return r;
  }

  static JSONObject kinds(String name) {
    JSONObject r = new JSONObject();
    OntologyElement el = ontology.getElement(name);
    JSONArray k = new JSONArray();
    if (el instanceof Individual) for (Concept c : ontology.getReasoner().getConcepts((Individual) el)) k.add(c.getWord());
    if (el instanceof Concept) for (Concept c : ontology.getReasoner().getSuperConcepts((Concept) el)) k.add(c.getWord());
    r.put("name", name); r.put("kinds", k);
    return r;
  }

  // The raw APE result for a line (APE as AceWiki calls it), with the plain DRS term for code-making.
  static JSONObject ape(String line) {
    JSONObject r = new JSONObject();
    ACEParser ape = APE.getParser();
    synchronized (ape) {
      ape.setClexEnabled(false);
      Lexicon lex = new Lexicon();
      for (OntologyElement oe : ontology.getOntologyElements())
        if (oe instanceof ACEOWLOntoElement) for (LexiconEntry le : ((ACEOWLOntoElement) oe).getLexiconEntries()) lex.addEntry(le);
      ACEParserResult pr = ape.getMultiOutput(line, lex, OutputType.DRS, OutputType.PARAPHRASE1, OutputType.OWLFSSPP);
      r.put("drs", pr.get(OutputType.DRS));
      r.put("paraphrase", pr.get(OutputType.PARAPHRASE1));
      r.put("owl", pr.get(OutputType.OWLFSSPP));
      r.put("messages", pr.getMessageContainer().toString());
    }
    return r;
  }

  static JSONObject forget(String line) {
    JSONObject r = new JSONObject(); r.put("line", line); r.put("verdict", "not found");
    for (OntologyElement oe : ontology.getOntologyElements()) {
      Article a = oe.getArticle();
      for (Sentence s : new ArrayList<Sentence>(a.getSentences()))
        if (s.getText("en").trim().equals(line.trim())) { a.remove(s); r.put("verdict", "forgotten"); return r; }
    }
    return r;
  }
}
