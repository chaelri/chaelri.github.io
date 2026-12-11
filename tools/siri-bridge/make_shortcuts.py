#!/usr/bin/env python3
"""Builds + signs the two Siri Shortcuts (Ask Island, What did Island say) into build/."""
import os, plistlib, subprocess, uuid
HERE = os.path.dirname(os.path.abspath(__file__))
TOKEN = open(os.path.expanduser("~/bling/secrets/siri-bridge-token")).read().strip()
BASE = "http://Charlies-MacBook-Pro.local:8797"

def var(uid, name):
    return {"Value": {"string": "￼", "attachmentsByRange": {"{0, 1}": {"Type": "ActionOutput", "OutputUUID": uid, "OutputName": name}}},
            "WFSerializationType": "WFTextTokenString"}

def text(s):
    return {"Value": {"string": s, "attachmentsByRange": {}}, "WFSerializationType": "WFTextTokenString"}

def workflow(actions, glyph):
    return {"WFWorkflowActions": actions, "WFWorkflowClientVersion": "2302.0.4", "WFWorkflowMinimumClientVersion": 900,
            "WFWorkflowMinimumClientVersionString": "900", "WFWorkflowIcon": {"WFWorkflowIconStartColor": 4282601983, "WFWorkflowIconGlyphNumber": glyph},
            "WFWorkflowTypes": [], "WFWorkflowInputContentItemClasses": [], "WFWorkflowImportQuestions": []}

a, b = str(uuid.uuid4()).upper(), str(uuid.uuid4()).upper()
ask = workflow([
    {"WFWorkflowActionIdentifier": "is.workflow.actions.ask", "WFWorkflowActionParameters": {"UUID": a, "WFAskActionPrompt": "What should I ask Claude?", "WFInputType": "Text"}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl", "WFWorkflowActionParameters": {
        "UUID": b, "WFURL": f"{BASE}/ask?t={TOKEN}", "WFHTTPMethod": "POST", "WFHTTPBodyType": "JSON", "ShowHeaders": False,
        "WFJSONValues": {"Value": {"WFDictionaryFieldValueItems": [{"WFItemType": 0, "WFKey": text("q"), "WFValue": var(a, "Provided Input")}]},
                         "WFSerializationType": "WFDictionaryFieldValue"}}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.showresult", "WFWorkflowActionParameters": {"Text": var(b, "Contents of URL")}},
], 59511)
c = str(uuid.uuid4()).upper()
upd = workflow([
    {"WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl", "WFWorkflowActionParameters": {"UUID": c, "WFURL": f"{BASE}/latest?t={TOKEN}", "WFHTTPMethod": "GET", "ShowHeaders": False}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.showresult", "WFWorkflowActionParameters": {"Text": var(c, "Contents of URL")}},
], 59446)

r, h = str(uuid.uuid4()).upper(), str(uuid.uuid4()).upper()
talk = workflow([
    {"WFWorkflowActionIdentifier": "is.workflow.actions.recordaudio", "WFWorkflowActionParameters": {
        "UUID": r, "WFRecordingStart": "Immediately", "WFRecordingEnd": "On Tap", "WFRecordingCompression": "Normal"}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl", "WFWorkflowActionParameters": {
        "UUID": h, "WFURL": f"{BASE}/ask-audio?t={TOKEN}", "WFHTTPMethod": "POST", "WFHTTPBodyType": "File", "ShowHeaders": False,
        "WFRequestVariable": {"Value": {"Type": "ActionOutput", "OutputUUID": r, "OutputName": "Recorded Audio"},
                              "WFSerializationType": "WFTextTokenAttachment"}}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.showresult", "WFWorkflowActionParameters": {"Text": var(h, "Contents of URL")}},
], 59511)

os.makedirs(os.path.join(HERE, "build"), exist_ok=True)
for name, wf in (("Ask Island", ask), ("What did Island say", upd), ("Talk to Island", talk)):
    raw = os.path.join(HERE, "build", name + ".unsigned.shortcut")
    with open(raw, "wb") as f:
        plistlib.dump(wf, f, fmt=plistlib.FMT_BINARY)
    subprocess.run(["shortcuts", "sign", "--mode", "anyone", "-i", raw, "-o", os.path.join(HERE, "build", name + ".shortcut")], check=True)
    os.remove(raw)
print("ok")
