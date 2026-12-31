// block: AceWiki in the page
// Link-time stand-ins for calls a page can't make: Patch points HermiT's waits and network calls here.
// A wait returns at once, and any network or resource load fails with a plain error.
package hermitpage;
/** Stand-ins used only in the page build of HermiT: a page has no threads to wait on and no network for jar resources. */
public final class NoWait {
  // stands in for Object.wait(): returns at once, as there is nothing to wait for
  public static void noWait(Object o) {}
  public static java.io.InputStream inputStream(java.net.URLConnection c) throws java.io.IOException { throw new java.io.IOException("no network in the page"); }
  public static java.net.URLConnection openConnection(java.net.URL u) { return new DeadConnection(u); }
  public static java.net.URLConnection openConnection(java.net.URL u, java.net.Proxy p) { return new DeadConnection(u); }
  public static java.io.InputStream openStream(java.net.URL u) throws java.io.IOException { throw new java.io.IOException("no resource loading in the page"); }
}
