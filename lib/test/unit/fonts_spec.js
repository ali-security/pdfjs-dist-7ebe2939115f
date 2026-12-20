/* Copyright 2017 Mozilla Foundation
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
'use strict';
var coreFonts = require('../../core/fonts.js');
var coreFontRenderer = require('../../core/font_renderer.js');
var displayFontLoader = require('../../display/font_loader.js');
var sharedUtil = require('../../shared/util.js');
var FontRendererFactory = coreFontRenderer.FontRendererFactory;
var FontFaceObject = displayFontLoader.FontFaceObject;
var ProblematicCharRanges = coreFonts.ProblematicCharRanges;
var PRIVATE_USE_OFFSET_START = coreFonts.PRIVATE_USE_OFFSET_START;
var PRIVATE_USE_OFFSET_END = coreFonts.PRIVATE_USE_OFFSET_END;
var isInt = sharedUtil.isInt;
var checkProblematicCharRanges = function checkProblematicCharRanges() {
 function printRange(limits) {
  return '[' + limits.lower.toString('16').toUpperCase() + ', ' + limits.upper.toString('16').toUpperCase() + ')';
 }
 var numRanges = ProblematicCharRanges.length;
 if (numRanges % 2 !== 0) {
  throw new Error('Char ranges must contain an even number of elements.');
 }
 var prevLimits, numChars = 0;
 for (var i = 0; i < numRanges; i += 2) {
  var limits = {
   lower: ProblematicCharRanges[i],
   upper: ProblematicCharRanges[i + 1]
  };
  if (!isInt(limits.lower) || !isInt(limits.upper)) {
   throw new Error('Range endpoints must be integers: ' + printRange(limits));
  }
  if (limits.lower < 0 || limits.upper < 0) {
   throw new Error('Range endpoints must be non-negative: ' + printRange(limits));
  }
  var range = limits.upper - limits.lower;
  if (range < 1) {
   throw new Error('Range must contain at least one element: ' + printRange(limits));
  }
  if (prevLimits) {
   if (limits.lower < prevLimits.lower) {
    throw new Error('Ranges must be sorted in ascending order: ' + printRange(limits) + ', ' + printRange(prevLimits));
   }
   if (limits.lower < prevLimits.upper) {
    throw new Error('Ranges must not overlap: ' + printRange(limits) + ', ' + printRange(prevLimits));
   }
  }
  prevLimits = {
   lower: limits.lower,
   upper: limits.upper
  };
  numChars += range;
 }
 var puaLength = PRIVATE_USE_OFFSET_END + 1 - PRIVATE_USE_OFFSET_START;
 if (numChars > puaLength) {
  throw new Error('Total number of chars must not exceed the PUA length.');
 }
 return {
  numChars: numChars,
  puaLength: puaLength,
  percentage: 100 * (numChars / puaLength)
 };
};
describe('Fonts', function () {
 it('checkProblematicCharRanges', function () {
  var EXPECTED_PERCENTAGE = 45;
  var result = checkProblematicCharRanges();
  expect(result.percentage).toBeLessThan(EXPECTED_PERCENTAGE);
 });
 describe('FontRendererFactory', function () {
  function int16(value) {
   return [
    value >> 8 & 0xFF,
    value & 0xFF
   ];
  }
  function int32(value) {
   return int16(value >> 16).concat(int16(value));
  }
  function buildTrueTypeFont() {
   var cmap = [].concat(int16(0), int16(1), int16(3), int16(1), int32(12), int16(4), int16(24), int16(0), int16(2), int16(2), int16(0), int16(0), int16(0x41), int16(0), int16(0x41), int16(-0x41), int16(0));
   var glyf = [].concat(int16(1), int16(0), int16(0), int16(100), int16(100), int16(2), int16(0), [
    1,
    1,
    1
   ], int16(0), int16(100), int16(-100), int16(0), int16(0), int16(100), [0]);
   var loca = [].concat(int16(0), int16(glyf.length >> 1));
   var tables = [
    {
     tag: 'cmap',
     data: cmap
    },
    {
     tag: 'glyf',
     data: glyf
    },
    {
     tag: 'loca',
     data: loca
    }
   ];
   var header = [].concat(int32(0x00010000), int16(tables.length), int16(0), int16(0), int16(0));
   var offset = header.length + 16 * tables.length;
   var body = [];
   for (var i = 0, ii = tables.length; i < ii; i++) {
    var tag = tables[i].tag;
    header.push(tag.charCodeAt(0), tag.charCodeAt(1), tag.charCodeAt(2), tag.charCodeAt(3));
    header = header.concat(int32(0), int32(offset), int32(tables[i].data.length));
    offset += tables[i].data.length;
    body = body.concat(tables[i].data);
   }
   return new Uint8Array(header.concat(body));
  }
  it('should compile TrueType glyphs into path commands', function () {
   var renderer = FontRendererFactory.create({
    data: buildTrueTypeFont(),
    fontMatrix: [
     0.001,
     0,
     0,
     0.001,
     0,
     0
    ]
   }, false);
   expect(renderer.getPathJs('A')).toEqual([
    { cmd: 'save' },
    {
     cmd: 'transform',
     args: [
      0.001,
      0,
      0,
      0.001,
      0,
      0
     ]
    },
    {
     cmd: 'scale',
     args: [
      'size',
      '-size'
     ]
    },
    {
     cmd: 'moveTo',
     args: [
      0,
      0
     ]
    },
    {
     cmd: 'lineTo',
     args: [
      100,
      0
     ]
    },
    {
     cmd: 'lineTo',
     args: [
      0,
      100
     ]
    },
    {
     cmd: 'lineTo',
     args: [
      0,
      0
     ]
    },
    { cmd: 'restore' }
   ]);
  });
  it('should replace non-number font matrix entries in glyph paths', function () {
   var renderer = FontRendererFactory.create({
    data: buildTrueTypeFont(),
    fontMatrix: [
     0.001,
     0,
     0,
     0.001,
     0,
     '0); c.injected = true; (0'
    ]
   }, false);
   var path = renderer.getPathJs('A');
   expect(path[1]).toEqual({
    cmd: 'transform',
    args: [
     0.001,
     0,
     0,
     0.001,
     0,
     0
    ]
   });
   for (var i = 0, ii = path.length; i < ii; i++) {
    if (path[i].cmd === 'scale' || !path[i].args) {
     continue;
    }
    for (var j = 0, jj = path[i].args.length; j < jj; j++) {
     expect(typeof path[i].args[j]).toEqual('number');
    }
   }
  });
 });
 describe('FontFaceObject', function () {
  function createContextMock() {
   var ctx = { calls: [] };
   [
    'save',
    'restore',
    'transform',
    'scale',
    'translate',
    'moveTo',
    'lineTo',
    'bezierCurveTo',
    'quadraticCurveTo'
   ].forEach(function (name) {
    ctx[name] = function () {
     ctx.calls.push({
      cmd: name,
      args: Array.prototype.slice.call(arguments)
     });
    };
   });
   return ctx;
  }
  it('should not evaluate glyph path commands as code', function () {
   var font = new FontFaceObject({ loadedName: 'g_font_1' }, { isEvalSupported: true });
   var cmds = [
    { cmd: 'save' },
    {
     cmd: 'transform',
     args: [
      0.001,
      0,
      0,
      0.001,
      0,
      '0); c.injected = true; (0'
     ]
    },
    {
     cmd: 'scale',
     args: [
      'size',
      '-size'
     ]
    },
    {
     cmd: 'moveTo',
     args: [
      0,
      0
     ]
    },
    { cmd: 'restore' }
   ];
   var requestedPath = null;
   var objs = {
    get: function (name) {
     requestedPath = name;
     return cmds;
    }
   };
   var ctx = createContextMock();
   var pathGenerator = font.getPathGenerator(objs, 'A');
   pathGenerator(ctx, 12);
   expect(requestedPath).toEqual('g_font_1_path_A');
   expect(ctx.injected).toBeUndefined();
   expect(ctx.calls).toEqual([
    {
     cmd: 'save',
     args: []
    },
    {
     cmd: 'transform',
     args: [
      0.001,
      0,
      0,
      0.001,
      0,
      '0); c.injected = true; (0'
     ]
    },
    {
     cmd: 'scale',
     args: [
      12,
      -12
     ]
    },
    {
     cmd: 'moveTo',
     args: [
      0,
      0
     ]
    },
    {
     cmd: 'restore',
     args: []
    }
   ]);
   expect(font.getPathGenerator(objs, 'A')).toBe(pathGenerator);
  });
 });
});