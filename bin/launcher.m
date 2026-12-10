#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <PDFKit/PDFKit.h>
#import <sys/socket.h>
#import <netinet/in.h>
#import <arpa/inet.h>

@interface AppDelegate : NSObject <NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler>
@property (strong, nonatomic) NSWindow *window;
@property (strong, nonatomic) WKWebView *webView;
@property (strong, nonatomic) NSTask *backendTask;
@property (strong, nonatomic) NSString *serverUrl;
@property (strong, nonatomic) NSTimer *pollTimer;
@property (assign, nonatomic) NSInteger pollAttempts;
@end

// Dieselben Anschlüsse wie PORTS in server.py
static const int kPorts[] = {5173, 8080, 8000, 18173, 18174, 18175};
static const int kPortAnzahl = sizeof(kPorts) / sizeof(kPorts[0]);

// Läuft dort wirklich die Toolbox? Auf 5173 oder 8080 kann auch ein ganz
// anderes Programm antworten — dessen Seite darf nie in diesem Fenster landen.
static BOOL istToolbox(int port) {
    int sock = socket(AF_INET, SOCK_STREAM, 0);
    if (sock < 0) return NO;

    struct timeval tv = { .tv_sec = 0, .tv_usec = 400000 };
    setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tv, sizeof tv);
    setsockopt(sock, SOL_SOCKET, SO_SNDTIMEO, (const char*)&tv, sizeof tv);
    int an = 1;
    setsockopt(sock, SOL_SOCKET, SO_NOSIGPIPE, &an, sizeof an);

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port);
    inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);

    BOOL treffer = NO;
    if (connect(sock, (struct sockaddr *)&addr, sizeof(addr)) == 0) {
        char anfrage[128];
        int laenge = snprintf(anfrage, sizeof anfrage, "GET /api/kennung HTTP/1.0\r\nHost: 127.0.0.1:%d\r\n\r\n", port);
        if (send(sock, anfrage, laenge, 0) == laenge) {
            char antwort[2048];
            size_t da = 0;
            ssize_t n;
            while (da < sizeof(antwort) - 1 && (n = recv(sock, antwort + da, sizeof(antwort) - 1 - da, 0)) > 0) da += n;
            antwort[da] = 0;
            treffer = strstr(antwort, "\"toolbox-lokal\"") != NULL;
        }
    }
    close(sock);
    return treffer;
}

static NSString *findPythonExecutable(NSString *appDir) {
    NSArray *candidates = @[
        [appDir stringByAppendingPathComponent:@"venv/bin/python3"],
        [appDir stringByAppendingPathComponent:@"../../../../venv/bin/python3"],
        @"/opt/homebrew/bin/python3",
        @"/usr/local/bin/python3",
        @"/usr/bin/python3"
    ];
    NSFileManager *fm = [NSFileManager defaultManager];
    for (NSString *path in candidates) {
        if ([fm isExecutableFileAtPath:path]) {
            return path;
        }
    }
    return nil;
}

@implementation AppDelegate

- (void)applicationDidFinishLaunching:(NSNotification *)aNotification {
    [self setupMenus];
    [self setupWindow];
    
    NSString *bundlePath = [[NSBundle mainBundle] bundlePath];
    NSString *appDir = [bundlePath stringByAppendingPathComponent:@"Contents/Resources/app"];
    
    // Fallback falls nicht direkt als Bundle ausgeführt:
    if (![[NSFileManager defaultManager] fileExistsAtPath:appDir]) {
        NSString *execDir = [[NSBundle mainBundle] executablePath].stringByDeletingLastPathComponent;
        appDir = [execDir stringByAppendingPathComponent:@"../Resources/app"];
        if (![[NSFileManager defaultManager] fileExistsAtPath:appDir]) {
            appDir = [[NSFileManager defaultManager] currentDirectoryPath];
        }
    }
    
    // Läuft die Toolbox schon?
    int foundPort = 0;
    for (int i = 0; i < kPortAnzahl; i++) {
        if (istToolbox(kPorts[i])) {
            foundPort = kPorts[i];
            break;
        }
    }
    
    if (foundPort > 0) {
        self.serverUrl = [NSString stringWithFormat:@"http://127.0.0.1:%d", foundPort];
        [self loadDashboard];
    } else {
        // Backend starten
        NSString *pyCmd = findPythonExecutable(appDir);
        if (!pyCmd) {
            NSAlert *alert = [[NSAlert alloc] init];
            alert.messageText = @"Python 3 nicht gefunden";
            alert.informativeText = @"Python 3 wurde auf diesem Mac nicht gefunden. Bitte installieren Sie Python 3, um die Toolbox nutzen zu können.";
            alert.alertStyle = NSAlertStyleCritical;
            [alert addButtonWithTitle:@"Beenden"];
            [alert runModal];
            [NSApp terminate:nil];
            return;
        }
        
        self.backendTask = [[NSTask alloc] init];
        self.backendTask.launchPath = pyCmd;
        self.backendTask.currentDirectoryPath = appDir;
        self.backendTask.arguments = @[@"server.py", @"--no-browser"];
        
        NSMutableDictionary *env = [[[NSProcessInfo processInfo] environment] mutableCopy];
        NSString *curPath = env[@"PATH"] ?: @"/usr/bin:/bin:/usr/sbin:/sbin";
        env[@"PATH"] = [NSString stringWithFormat:@"/opt/homebrew/bin:/usr/local/bin:%@", curPath];
        self.backendTask.environment = env;
        
        @try {
            [self.backendTask launch];
        } @catch (NSException *exception) {
            NSAlert *alert = [[NSAlert alloc] init];
            alert.messageText = @"Fehler beim Starten des Backends";
            alert.informativeText = [NSString stringWithFormat:@"Das Python-Backend konnte nicht gestartet werden: %@", exception.reason];
            alert.alertStyle = NSAlertStyleCritical;
            [alert addButtonWithTitle:@"Beenden"];
            [alert runModal];
            [NSApp terminate:nil];
            return;
        }
        
        self.pollAttempts = 0;
        self.pollTimer = [NSTimer scheduledTimerWithTimeInterval:0.2
                                                          target:self
                                                        selector:@selector(pollServerReady:)
                                                        userInfo:nil
                                                         repeats:YES];
    }
}

- (void)pollServerReady:(NSTimer *)timer {
    self.pollAttempts++;
    int foundPort = 0;
    for (int i = 0; i < kPortAnzahl; i++) {
        if (istToolbox(kPorts[i])) {
            foundPort = kPorts[i];
            break;
        }
    }
    
    if (foundPort > 0) {
        [self.pollTimer invalidate];
        self.pollTimer = nil;
        self.serverUrl = [NSString stringWithFormat:@"http://127.0.0.1:%d", foundPort];
        [self loadDashboard];
    } else if (self.pollAttempts > 40) { // 8 Sekunden Timeout
        [self.pollTimer invalidate];
        self.pollTimer = nil;
        NSAlert *alert = [[NSAlert alloc] init];
        alert.messageText = @"Start überschritten";
        alert.informativeText = @"Der lokale Server hat nicht rechtzeitig geantwortet.";
        alert.alertStyle = NSAlertStyleWarning;
        [alert addButtonWithTitle:@"Erneut versuchen"];
        [alert addButtonWithTitle:@"Beenden"];
        if ([alert runModal] == NSAlertFirstButtonReturn) {
            self.pollAttempts = 0;
            self.pollTimer = [NSTimer scheduledTimerWithTimeInterval:0.2
                                                              target:self
                                                            selector:@selector(pollServerReady:)
                                                            userInfo:nil
                                                             repeats:YES];
        } else {
            [NSApp terminate:nil];
        }
    }
}

- (void)setupWindow {
    NSRect frame = NSMakeRect(0, 0, 1240, 820);
    NSUInteger style = NSWindowStyleMaskTitled |
                       NSWindowStyleMaskClosable |
                       NSWindowStyleMaskMiniaturizable |
                       NSWindowStyleMaskResizable;
    
    self.window = [[NSWindow alloc] initWithContentRect:frame
                                              styleMask:style
                                                backing:NSBackingStoreBuffered
                                                  defer:NO];
    self.window.title = @"Toolbox – PDF, Bilder & mehr";
    self.window.minSize = NSMakeSize(780, 560);
    [self.window center];
    [self.window setFrameAutosaveName:@"PDFToolForAllMainWindow"];
    self.window.delegate = self;
    
    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    [config.userContentController addScriptMessageHandler:self name:@"printPdf"];
    self.webView = [[WKWebView alloc] initWithFrame:self.window.contentView.bounds configuration:config];
    self.webView.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    self.webView.navigationDelegate = self;
    self.webView.UIDelegate = self;
    
    [self.window.contentView addSubview:self.webView];
    [self.window makeKeyAndOrderFront:nil];
}

- (void)loadDashboard {
    if (self.serverUrl) {
        NSURL *url = [NSURL URLWithString:self.serverUrl];
        NSURLRequest *req = [NSURLRequest requestWithURL:url];
        [self.webView loadRequest:req];
    }
}

- (BOOL)windowShouldClose:(NSWindow *)sender {
    [self.window orderOut:nil];
    return NO;
}

- (BOOL)applicationShouldHandleReopen:(NSApplication *)sender hasVisibleWindows:(BOOL)flag {
    [self.window makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
    return YES;
}

- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)sender {
    if (self.backendTask && [self.backendTask isRunning]) {
        [self.backendTask terminate];
    }
    return NSTerminateNow;
}

// Download Support in macOS 11.3+ / 12+
- (void)webView:(WKWebView *)webView navigationAction:(WKNavigationAction *)navigationAction didBecomeDownload:(WKDownload *)download {
    download.delegate = self;
}

- (void)webView:(WKWebView *)webView navigationResponse:(WKNavigationResponse *)navigationResponse didBecomeDownload:(WKDownload *)download {
    download.delegate = self;
}

- (void)download:(WKDownload *)download decideDestinationUsingResponse:(NSURLResponse *)response suggestedFilename:(NSString *)suggestedFilename completionHandler:(void (^)(NSURL * _Nullable))completionHandler {
    NSString *downloadsDir = [NSSearchPathForDirectoriesInDomains(NSDownloadsDirectory, NSUserDomainMask, YES) firstObject];
    NSString *destPath = [downloadsDir stringByAppendingPathComponent:suggestedFilename];
    
    NSFileManager *fm = [NSFileManager defaultManager];
    if ([fm fileExistsAtPath:destPath]) {
        NSString *baseName = [suggestedFilename stringByDeletingPathExtension];
        NSString *ext = [suggestedFilename pathExtension];
        int count = 1;
        while ([fm fileExistsAtPath:destPath]) {
            NSString *newName = [NSString stringWithFormat:@"%@ (%d).%@", baseName, count++, ext];
            destPath = [downloadsDir stringByAppendingPathComponent:newName];
        }
    }
    completionHandler([NSURL fileURLWithPath:destPath]);
}

// Öffnet externe Links im Standardbrowser, erlaubt lokale Navigation und Downloads
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)navigationAction preferences:(WKWebpagePreferences *)preferences decisionHandler:(void (^)(WKNavigationActionPolicy, WKWebpagePreferences *))decisionHandler {
    if (@available(macOS 11.3, *)) {
        if (navigationAction.shouldPerformDownload) {
            decisionHandler(WKNavigationActionPolicyDownload, preferences);
            return;
        }
    }
    
    NSURL *url = navigationAction.request.URL;
    NSString *scheme = url.scheme.lowercaseString;
    
    if ([scheme isEqualToString:@"blob"]) {
        decisionHandler(WKNavigationActionPolicyAllow, preferences);
        return;
    }
    
    NSString *host = url.host;
    if (host && ![host isEqualToString:@"127.0.0.1"] && ![host isEqualToString:@"localhost"]) {
        [[NSWorkspace sharedWorkspace] openURL:url];
        decisionHandler(WKNavigationActionPolicyCancel, preferences);
        return;
    }
    decisionHandler(WKNavigationActionPolicyAllow, preferences);
}

- (WKWebView *)webView:(WKWebView *)webView createWebViewWithConfiguration:(WKWebViewConfiguration *)configuration forNavigationAction:(WKNavigationAction *)navigationAction windowFeatures:(WKWindowFeatures *)windowFeatures {
    if (navigationAction.targetFrame == nil) {
        NSURL *url = navigationAction.request.URL;
        if (url) {
            [[NSWorkspace sharedWorkspace] openURL:url];
        }
    }
    return nil;
}

// Dateiauswahl-Dialog (<input type="file">) in WKWebView unterstuetzen
- (void)webView:(WKWebView *)webView runOpenPanelWithParameters:(WKOpenPanelParameters *)parameters initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray<NSURL *> * _Nullable URLs))completionHandler {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.allowsMultipleSelection = parameters.allowsMultipleSelection;
    panel.canChooseDirectories = parameters.allowsDirectories;
    panel.canChooseFiles = YES;
    panel.resolvesAliases = YES;
    
    if (self.window) {
        [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result) {
            if (result == NSModalResponseOK) {
                completionHandler(panel.URLs);
            } else {
                completionHandler(nil);
            }
        }];
    } else {
        [panel beginWithCompletionHandler:^(NSModalResponse result) {
            if (result == NSModalResponseOK) {
                completionHandler(panel.URLs);
            } else {
                completionHandler(nil);
            }
        }];
    }
}

// JavaScript alert(...) in nativem NSAlert anzeigen
- (void)webView:(WKWebView *)webView runJavaScriptAlertPanelWithMessage:(NSString *)message initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(void))completionHandler {
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"Toolbox";
    alert.informativeText = message ?: @"";
    alert.alertStyle = NSAlertStyleInformational;
    [alert addButtonWithTitle:@"OK"];
    if (self.window) {
        [alert beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse returnCode) {
            completionHandler();
        }];
    } else {
        [alert runModal];
        completionHandler();
    }
}

// JavaScript confirm(...) in nativem NSAlert mit OK/Abbrechen bestaetigen
- (void)webView:(WKWebView *)webView runJavaScriptConfirmPanelWithMessage:(NSString *)message initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(BOOL result))completionHandler {
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"Toolbox";
    alert.informativeText = message ?: @"";
    alert.alertStyle = NSAlertStyleInformational;
    [alert addButtonWithTitle:@"OK"];
    [alert addButtonWithTitle:@"Abbrechen"];
    if (self.window) {
        [alert beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse returnCode) {
            completionHandler(returnCode == NSAlertFirstButtonReturn);
        }];
    } else {
        NSModalResponse returnCode = [alert runModal];
        completionHandler(returnCode == NSAlertFirstButtonReturn);
    }
}

// WKScriptMessageHandler für native PDFKit-Druckfunktion aus dem Frontend
- (void)userContentController:(WKUserContentController *)userContentController didReceiveScriptMessage:(WKScriptMessage *)message {
    if ([message.name isEqualToString:@"printPdf"]) {
        NSString *base64Str = message.body;
        if ([base64Str isKindOfClass:[NSString class]] && base64Str.length > 0) {
            NSData *pdfData = [[NSData alloc] initWithBase64EncodedString:base64Str options:NSDataBase64DecodingIgnoreUnknownCharacters];
            if (pdfData && pdfData.length > 0) {
                PDFDocument *pdfDoc = [[PDFDocument alloc] initWithData:pdfData];
                if (pdfDoc) {
                    dispatch_async(dispatch_get_main_queue(), ^{
                        NSPrintInfo *printInfo = [NSPrintInfo sharedPrintInfo];
                        [printInfo setHorizontalPagination:NSPrintingPaginationModeFit];
                        [printInfo setVerticalPagination:NSPrintingPaginationModeAutomatic];
                        NSPrintOperation *printOp = [pdfDoc printOperationForPrintInfo:printInfo scalingMode:kPDFPrintPageScaleToFit autoRotate:YES];
                        [printOp setShowsPrintPanel:YES];
                        [printOp setShowsProgressPanel:YES];
                        if (self.window) {
                            [printOp runOperationModalForWindow:self.window delegate:nil didRunSelector:nil contextInfo:nil];
                        } else {
                            [printOp runOperation];
                        }
                    });
                }
            }
        }
    }
}

- (void)printMenuAction:(id)sender {
    [self.webView evaluateJavaScript:@"window.dispatchEvent(new CustomEvent('app-request-print'))" completionHandler:nil];
}

- (void)setupMenus {
    NSMenu *mainMenu = [[NSMenu alloc] init];
    
    // 1. App Menu
    NSMenuItem *appMenuItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:appMenuItem];
    NSMenu *appMenu = [[NSMenu alloc] initWithTitle:@"Toolbox"];
    [appMenuItem setSubmenu:appMenu];
    
    [appMenu addItemWithTitle:@"Über Toolbox" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [appMenu addItem:[NSMenuItem separatorItem]];
    [appMenu addItemWithTitle:@"Toolbox ausblenden" action:@selector(hide:) keyEquivalent:@"h"];
    NSMenuItem *hideOthers = [appMenu addItemWithTitle:@"Andere ausblenden" action:@selector(hideOtherApplications:) keyEquivalent:@"h"];
    [hideOthers setKeyEquivalentModifierMask:NSEventModifierFlagOption | NSEventModifierFlagCommand];
    [appMenu addItemWithTitle:@"Alle einblenden" action:@selector(unhideAllApplications:) keyEquivalent:@""];
    [appMenu addItem:[NSMenuItem separatorItem]];
    [appMenu addItemWithTitle:@"Toolbox beenden" action:@selector(terminate:) keyEquivalent:@"q"];
    
    // 2. Ablage (File) Menu
    NSMenuItem *fileMenuItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:fileMenuItem];
    NSMenu *fileMenu = [[NSMenu alloc] initWithTitle:@"Ablage"];
    [fileMenuItem setSubmenu:fileMenu];
    
    NSMenuItem *printItem = [fileMenu addItemWithTitle:@"Drucken…" action:@selector(printMenuAction:) keyEquivalent:@"p"];
    printItem.target = self;
    
    // 3. Bearbeiten (Edit) Menu
    NSMenuItem *editMenuItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:editMenuItem];
    NSMenu *editMenu = [[NSMenu alloc] initWithTitle:@"Bearbeiten"];
    [editMenuItem setSubmenu:editMenu];
    
    [editMenu addItemWithTitle:@"Widerrufen" action:@selector(undo:) keyEquivalent:@"z"];
    NSMenuItem *redoItem = [editMenu addItemWithTitle:@"Wiederholen" action:@selector(redo:) keyEquivalent:@"Z"];
    [redoItem setKeyEquivalentModifierMask:NSEventModifierFlagShift | NSEventModifierFlagCommand];
    [editMenu addItem:[NSMenuItem separatorItem]];
    [editMenu addItemWithTitle:@"Ausschneiden" action:@selector(cut:) keyEquivalent:@"x"];
    [editMenu addItemWithTitle:@"Kopieren" action:@selector(copy:) keyEquivalent:@"c"];
    [editMenu addItemWithTitle:@"Einsetzen" action:@selector(paste:) keyEquivalent:@"v"];
    [editMenu addItemWithTitle:@"Alles auswählen" action:@selector(selectAll:) keyEquivalent:@"a"];
    
    // 3. Ansicht (View) Menu
    NSMenuItem *viewMenuItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:viewMenuItem];
    NSMenu *viewMenu = [[NSMenu alloc] initWithTitle:@"Ansicht"];
    [viewMenuItem setSubmenu:viewMenu];
    
    NSMenuItem *reloadItem = [viewMenu addItemWithTitle:@"Neu laden" action:@selector(reloadAction:) keyEquivalent:@"r"];
    reloadItem.target = self;
    
    // 4. Fenster (Window) Menu
    NSMenuItem *windowMenuItem = [[NSMenuItem alloc] init];
    [mainMenu addItem:windowMenuItem];
    NSMenu *windowMenu = [[NSMenu alloc] initWithTitle:@"Fenster"];
    [windowMenuItem setSubmenu:windowMenu];
    
    [windowMenu addItemWithTitle:@"Minimieren" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [windowMenu addItemWithTitle:@"Zoomen" action:@selector(performZoom:) keyEquivalent:@""];
    [windowMenu addItem:[NSMenuItem separatorItem]];
    [windowMenu addItemWithTitle:@"Alle nach vorne bringen" action:@selector(arrangeInFront:) keyEquivalent:@""];
    
    [NSApp setMainMenu:mainMenu];
}

- (void)reloadAction:(id)sender {
    [self.webView reload];
}

@end

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        AppDelegate *delegate = [[AppDelegate alloc] init];
        app.delegate = delegate;
        [app run];
    }
    return 0;
}
