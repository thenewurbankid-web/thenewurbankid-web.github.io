package shim;
import java.util.*;
/** ClassLoader.loadClass in the page: the classes the libraries load by name, listed here so the compiler keeps them. */
public class Loader {
  static final Map<String, Class<?>> KNOWN = new HashMap<>();
  static {
    KNOWN.put("org.apache.xerces.impl.dv.dtd.DTDDVFactoryImpl", org.apache.xerces.impl.dv.dtd.DTDDVFactoryImpl.class);
    KNOWN.put("ch.uzh.ifi.attempto.acewiki.aceowl.ACEOWLEngine", ch.uzh.ifi.attempto.acewiki.aceowl.ACEOWLEngine.class);
    KNOWN.put("org.apache.xerces.parsers.SAXParser", org.apache.xerces.parsers.SAXParser.class);
    KNOWN.put("org.apache.xerces.jaxp.SAXParserFactoryImpl", org.apache.xerces.jaxp.SAXParserFactoryImpl.class);
    KNOWN.put("org.apache.xerces.jaxp.DocumentBuilderFactoryImpl", org.apache.xerces.jaxp.DocumentBuilderFactoryImpl.class);
    KNOWN.put("org.apache.xerces.parsers.XIncludeAwareParserConfiguration", org.apache.xerces.parsers.XIncludeAwareParserConfiguration.class);
    KNOWN.put("org.apache.xerces.parsers.XML11Configuration", org.apache.xerces.parsers.XML11Configuration.class);
  }
  public static Class<?> load(String name) throws ClassNotFoundException {
    Class<?> c = KNOWN.get(name); if (c != null) return c;
    throw new ClassNotFoundException(name);
  }
  /** System properties that point JAXP and SAX at Xerces. */
  public static void setUp() {
    System.setProperty("org.xml.sax.driver", "org.apache.xerces.parsers.SAXParser");
    System.setProperty("javax.xml.parsers.SAXParserFactory", "org.apache.xerces.jaxp.SAXParserFactoryImpl");
    System.setProperty("javax.xml.parsers.DocumentBuilderFactory", "org.apache.xerces.jaxp.DocumentBuilderFactoryImpl");
    System.setProperty("org.apache.xerces.xni.parser.XMLParserConfiguration", "org.apache.xerces.parsers.XIncludeAwareParserConfiguration");
  }
}
