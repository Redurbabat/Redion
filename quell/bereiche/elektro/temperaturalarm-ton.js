"use strict";
/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/bereiche/elektro/temperaturalarm-ton.ts (npm run bauen:ts). */
const TemperaturalarmTon = (() => {
    const aufnahmen = {
        taster: 'UklGRjwNAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YRgNAAAAAB4Etw5AG3glmCtALPYpiyjCJrUkBiTGIiAdfxNfDYoIgfuY7L3i2t0u4+Dt' +
            'lPYoAY4F1/qU7ZjjMNWWyIXD8b3GuwfDp82J24jnBO+F+2wCcgWQGbQsJDa8SJRWklhVW/dV1ETRLpcYOgnF/LjuyeR943HnheZ24kLhCN/r3TLest0D3kTe' +
            'X+ek88fxte6n7jvo9+JH3djZx+F67yX9JAjCG8Mw2S4aMgpByTwtNVUwTS5dLTAbxhoSGWr7/f5m6QvCfeoQ1ZCuchD//aWQZ+DYLc0dojm1KD0N3iCY+W3m' +
            'Lgjv8f7eqfEM7i3jCtpv5FsXNyiOCUwX6zdqKZUgmRv8CFMszDPL4OrCT8wbtfXSPvqV5lbUyr77tO7k7xjJJm0Uu/Q42xrS4fj0IfYPNACI7tvEe9yADB4P' +
            'jSmdMmz1webFG84zui46KgQaFQkoCLsTBCq4N8AlOwXW7mbm9OXQ3x/VN9F3zXnG6sos4Ijsx+Pw6f39k/0LA54T2wuACaUW+w4GEdsmzhoL/4n+3gCG/qQK' +
            'ORRdEAMMjQv3E0AdXReTEKoPGQfi/qX5du5p5rLiDd1W3R3mj+1V6jTi4+La6Frws/xfA/ECIAW8B+gP3B6dImAeoSDGIGkbBxjvE18PYQwxCG4GbwS9/WT9' +
            '9gCN+3n2LPjN+S766PQ97KrqzenQ5NbkSuuR8czwfeyG76D25v1SBckFdwj/E64XexXTF/0YjRnbF5YUpxe1E3AHRAQuAL/5Kf5p/3H6nfvK/KL7kPlo9bL0' +
            'ffJ97j3ya/Ps71Lzc/Ki7CryQPh296779PwA+WgA1wnNCTINZBKUETUQsgzdCn0QwxCRC3MLHQkiBKUEigVzAzz/Ffa/7cDuxfOA9Dv0CfUn8ULtovMm/k4B' +
            'I/7M+cv12PS7+Ob9SgFMARv9A/v2/48H7w3EEeEToxbrFVoRTBFiEuALBAVZBKsBcftY+BH1z/Am8VXxIPAE82f0UPJy8x/34vrV/gEDgwbnBY8DnANIBFQG' +
            'oQgbCIEHXgbQBNAGJwmoCRIKmQjIBusGRAZnBHoDCAJq/i78Dvsh9hPy2/FK7xztpO5r7rLs++wR777xS/R196n5DPuG/lkBXQPOBlgIgwhJCHgHtgnKCk4I' +
            '2AhwCXcH6AekCEAHRQWqAl0A0v4l/mT9pPpe+HD3u/Vx9JnzxvKn8qrx4fBh8ujzz/Ty9zL8W/26/VwA5wG+A1IHMwhVCXgLZgkmCMgJngnrCSoKswgbCMAG' +
            'xgWCB1QIqgemBVYC4ADy/qv7J/s4+un2TfUc9DLyRvIY86/zovXF9pP20/iU+xL8+P2qAIIBdwO3BQMG0QYuB+oF1QXSBnUHbgeKBgkGygX2BNMENwXKBNsD' +
            '8QLUAYMAy/8b/5T96fyW/An7lPre+jX6kPr4+r36Y/zG/cf9/P7B/8L/QwGrAmIDMQTjA10DhgP6AlAClgL9AhQDwgJOAmICDQIKAfYAuABu/woAgwHdAO0A' +
            'owHv/2T/DAGqAAwACwGKAGr/6f9FAFkAhAEwAsIBAgIVAkoBqwEXAhEB3gDeAGL/eP4r/gD9JPw7/GH8B/yW+/n7v/yf/TX/oQBUAeQB7gG0ARMChAKRAmAC' +
            'uAH/ADYBywGWAbMBgwIrAoUBFgIxApQBZQHeAAYAwv/3/1MAGgB0/3f/QP9n/p/+Mv83/vv80vzO/DD9df4T/+n+hP91ANMAPgEQAoEC9QGCARoCjQKMAsYC' +
            'UQJiAVYBiAFqAbgBFwKbAbMAcgCEAEYAUgAjAOX++P2h/dv8nfwv/TX93vzk/AH9Sv3a/Sr+NP5t/sj+F/9a/4r/y/8HAB8AlgBBAVYBOgEqAbEAnAA9ATwB' +
            'zAACAesAKAAEACUAsv9+/6H/T//O/nr+Kv7S/Y79mf2s/VD9If2J/dr9Ev6S/uT++v5y/xwAhgDXAAQBAwEpAU4BSAFtAXUBEwHqAPcAkgAZAAUA6P+w/9v/' +
            'AQCH/xP/Kv8w/w//Kv/+/nf+Tf5N/kn+zf5B/x3/Uv+6/5v/8f++AL8AzgCPAYYB/QBhAcEBaQFZAV4BzwBXADsAAACi/0T//f6+/mn+XP6D/hX+c/12/aT9' +
            't/0R/kL+KP5e/sf+Kf+5/xsAIQBMAI0A2ABxAdMBwAHhASUCLwJJAksC9wHBAYwBCwHDAJcA9v9v/0//6/5u/lP+Ef6S/Zf95P3L/bX9FP5T/k/+qP4n/y3/' +
            'KP94/5T/iv/r/08AUQBvAMUA5gD8AE4BlAGgAZsBkAFoATcBJAERAcMAWgAAAJj/Mf8D/+n+rv58/mT+T/5O/nf+ov60/tT+E/9E/17/if+z/8H/7/9OAIgA' +
            'oQDPAOUA3gAPAVkBXAFAATkBFQHbAMwAvgB3AC8ADgDc/5z/ff9a/w7/3v7k/uD+zf7V/t7+0f7n/ir/XP+A/7//8v8DACgAZQCEAJ4A0QDpANoA2wDoAN0A' +
            '2wDvAOIAtQCeAIcAagBKACYAAQDa/7T/jv9r/0v/MP8b/w7/CP8K/xT/Jv8//17/gv+q/9P//f8lAEwAbgCMAKUAtwDEAMsAzADIAL8AsgChAI4AeABgAEcA' +
            'LQARAPb/2v++/6T/i/91/2H/Uf9F/z//Pf9B/0z/W/9x/4v/qf/K/+z/EAAzAFMAcQCKAJ8ArgC3ALoAtwCvAKMAkgB+AGcATgA1ABsAAgDp/9L/vf+p/5j/' +
            'if99/3P/bP9p/2n/bf90/3//jv+g/7X/zf/n/wMAHgA5AFMAagB+AI4AmQCgAKEAnQCUAIcAdQBhAEoAMgAZAAAA6P/S/77/rP+e/5L/if+E/4H/gv+F/4v/' +
            'k/+d/6r/uf/J/9v/7v8CABYAKgA+AFAAYABuAHkAgACEAIMAfgB2AGoAWgBHADMAHQAHAPH/2//I/7f/qP+c/5T/j/+O/4//lP+b/6T/r/+8/8r/2f/o//j/' +
            'CAAXACYANABBAE0AVwBfAGQAaABoAGUAYABYAE0APwAwAB8ADQD6/+j/1v/G/7j/rP+j/53/m/+b/57/pP+t/7j/xP/S/+D/7//+/wwAGQAmADEAOwBDAEoA' +
            'TwBSAFMAUwBQAEsARQA9ADMAJwAbAA0A///w/+L/1f/I/77/tf+v/6v/qv+r/6//tv++/8n/1f/i//D//f8LABcAIwAtADYAPQBCAEYARwBHAEUAQgA9ADYA' +
            'LwAnAB0AEwAJAP7/8//o/97/1f/M/8X/v/+8/7r/uv+8/8D/x//P/9j/4//u//r/BgASAB0AJgAvADYAOwA+AD8APwA9ADkANAAuACcAHwAWAA0ABAD7//L/' +
            '6v/i/9v/1f/Q/8z/yf/I/8j/yv/N/9H/1//e/+b/7//4/wIADAAVAB4AJgAsADIANQA3ADcANgAzAC4AKQAiABsAEwALAAIA+v/y/+v/5f/f/9r/1//U/9L/' +
            '0v/T/9T/1//b/9//5f/r//L/+f8BAAgAEAAXAB0AIwAoACsALgAuAC4ALAApACQAHwAZABIACgADAPv/9P/u/+j/4//f/9v/2f/Y/9j/2f/b/97/4v/m/+v/' +
            '8P/2//z/AgAIAA0AEwAYABwAIAAjACUAJgAmACQAIgAfABsAFgAQAAoABAD+//f/8f/s/+f/4//g/97/3f/d/97/4P/j/+b/6v/v//P/+P/+/wMACAAMABEA' +
            'FAAYABoAHQAeAB8AHgAdABwAGQAWABIADgAJAAQA///6//X/8P/s/+j/5v/j/+L/4v/i/+T/5v/p/+3/8f/1//r//v8DAAcACwAPABIAFQAXABgAGQAaABkA' +
            'GAAXABQAEgAPAAsABwAEAP//+//3//T/8P/t/+v/6f/n/+f/5//o/+r/7P/v//L/9v/6//7/AgAGAAoADQAQABIAFAAVABYAFgAWABQAEwARAA4ADAAJAAYA' +
            'AgD///z/+f/2//P/8f/v/+3/7P/s/+z/7P/t/+//8f/0//f/+v/+/wEABAAHAAoADQAPABAAEQASABIAEQAQAA8ADQALAAkABgAEAAEA///8//r/+P/2//X/' +
            '9P/z//L/8v/y//P/9P/1//b/+P/6//z//v8AAAIABAAGAAgACQALAAsADAAMAAwACwAKAAkACAAGAAQAAwABAP///v/8//v/+f/4//j/9//3//f/9//4//j/' +
            '+f/6//v//P/+////AAABAAMABAAFAAYABgAHAAcABwAHAAcABgAGAAUABAADAAIAAQAAAP///v/9//z/+//7//v/+//7//v/+//7//z//f/9//7//////wAA' +
            'AQACAAIAAwADAAMABAAEAAQABAAEAAMAAwADAAIAAgABAAAAAAD//////v/+//7//f/9//3//f/9//7//v/+//7/////////AAAAAAAAAQABAAEAAQABAAEA' +
            'AQABAAEAAQABAAEAAQABAAEAAAAAAAAAAAAAAAAA//////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        relais: 'SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAKAAAE' +
            'ywA7Ozs7Ozs7OztRUVFRUVFRUVFRZ2dnZ2dnZ2dnZ319fX19fX19fX2SkpKSkpKSkpKSqKioqKioqKioqL6+vr6+vr6+vr7U' +
            '1NTU1NTU1NTU6urq6urq6urq6v////////////8AAAAATGF2YzYxLjE5AAAAAAAAIj0AAAAAJAP4AAAAAAAABMsfmyGMAAAA' +
            'AAAAAAAAAAAAAP/zQMQAEgpGYClDEAASHd30RNERNw4ty/3d858hCZCfzn/nfI3IQn/1Pnf/87yAYs5znPnoRpznIQhG87oE' +
            'AAAQ0hG9CCwfHAgcBB3/D/rh/5OUB8+qf+///+//AAgWsqxDEzzBdjiJ//NCxBIYgk6tlYYQALRJzZIMgcdwhjEsx1CO5XQz' +
            'wV5NEtr+jaFf5QQGVewT/I/jMZt6mS63ZyHboh8ggDBvqe8gp3cMUBCgVJ9IkYNWUMH7riqKqBUK/+gT/9gFPq///PDP8owB' +
            '/ccH//NAxAwW29q9lYsoAIpJp+gEOlc7QkiibGIHzo6GN29fo//2IgE//WLChyFFw/7rvq/Uuy1sToyWKl91o6Vbh96BwxZl' +
            'F3Szf+j///sd3Z6vY5Rf///////qOD6VttkkcjtkrtkDANr/80LECxdD0xZdiSgCCDimUxM6AZpPBAl34gwzYqwoXFsTKGpE' +
            'GsJF1Qj1Rk2sQjrZLsn+ggxQ+df//8hCTi6tf6e9WZFS/FyCAckWdCIT/////ox2+r3///////yXFNY3445UiBTWjdX/80DE' +
            'ChXQ5wZbz0gCpLlXBgaPRLnNhQkyVbUzSLTq2ZoT7rPFgKlHPSKUooU2KJH7rOLH0LRVg8R1A0+GolxKd9l3U87VBV1YiK+G' +
            'hKd6v877v+RUBQVHgqdVqYNj2vkQvhP73BUit//zQsQNF0I+1lwwR2ycSNANLqLQo5LtpqWSFJMSmHMO2EkcSinbZyjf43TI' +
            'JCZwTnFNLE34DimEtasSU4ua0uK95WLJf1SLkKCh5EQxtaD1Ic67h4pYeYSxZr49iYIHrbLmyFDf289k8f/zQMQMFRDawlph' +
            'hnCd9txALKR0jlIoHI27TiVkzBztBccGikrkqqrDii4ftCCATjmCrFvcKijx6J40DYaCDQ0QKpPKNhS2WW5AsGo0WZd/6/+u' +
            'uYpVZRMSENc2A0BJq2rUk74okk5i//NCxBIUSLKyfUYYAOWLKdSQC1+7ON8WlmgcSgFwyfKoqChtJ08aMzzQ2HKvU+Egb0CZ' +
            'AVCQdNBQNLOlq0LDTOVDXWo8sy5krcO/9SoANiAQQYQDAZiAIAAX8THrwwf5py/0f/T/yE51//NAxBwTie6KP4VQAP/ECBVE' +
            'SKo8Hy//5QLowRQrCqFCBCIX+n/lwuSI8ShVLLNITm//lQKCwFEQVEU9//6k1UxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVX/80LEKAAAA0gBwAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=',
        hupe: 'SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/84jAAAAAAAAAAAAASW5mbwAAAA8AAAAMAAAO' +
            'oAAnJycnJycnJzs7Ozs7Ozs7Tk5OTk5OTk5iYmJiYmJiYmJ2dnZ2dnZ2domJiYmJiYmJnZ2dnZ2dnZ2dsbGxsbGxsbHExMTE' +
            'xMTExNjY2NjY2NjY2Ozs7Ozs7Ozs//////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJAOAAAAAAAAADqAwAsSQAAAA' +
            'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
            'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/84jEADfb2oxDWHgBAiD+P4/j+P4/kORikl8b' +
            'ht/3/h+X508YnIDR7AIzSs2rM4U+0ydc7x48eRKXve94anJWGrAFAAQAQAYBMEIa0POs6EMUCsVisVicUCHoeh6HnOaZpnWz' +
            '0xSkB48eMivV6vV6vT6HnOaZOB6BNBcC4ODGc51mgaCGKxkePIlL3ve994o/fs7+Pf//////5vvFHkB4/f33//73ve+/701d' +
            '+r1er3+83///9P/inzd48eU173vSlKUpSBEfv36vT6Hoez4V6vZ497////5vDfvFYrFYrImrx3jygAAAAeHh4epOg8CgAygB' +
            'GQsAWNEgBW1CTT0zeNWS9aVvF8kukhgKT/pWsBQLMMlTeQ6nBjKJidGCCEX/84jEM0p8Fp5fmNgAzOHUNXFqJuPbuNLahz4x' +
            'RFqTBRQFTqAWDJGYCbi0LR4PmCXEMLaZVYvEis3FE0wISw13dAQiVJT0t2CAgTDA9TJYzPVBWWvETC/e7/GGw42zz7nxCcYK' +
            'gxqU0tWtWiUIMIIRYr/e//ijRgB4NCX//6zcsODoemaF9YaVuMdBwuDO9GqkObq3v5DZgA6JBtLeyY73n8+gCw0knfw/4lKQ' +
            '4gQ2lMZltbJ6yy7XX9mv+YAIJFOf//MJwX//vaowI0+H//ylLq9/01NVdkkAG+/LeNK+xCB1dZZfjc//8cCXN///7ohAs///' +
            '+b//0ShDnf//9wsrz///vSBAAyy1Gmxz3Jymv2J3dmrfsQ3SxxwldQSOCk3/84jEHD9EFni53KgA8WQ8aZjGYoBQiC10Gx0L' +
            'ESbIiiZz5sXkiLoDGhnoWihgkBALAwsPwNuREDS4IJgXYtqReOLmRNGZOk2SxDSUGoRYnTYUqRgJGEO8HrFtTNSTSTuti8mx' +
            'igIDAGgwDEYkA4idQv6LYLKICXD59K59A/psmgXVwtyAcNDrI21rQTRbUyaKikITAVFABQlEpD0Tx+iy7JrqpJJzYxFdAwYB' +
            'ADjEJSJJFS2Xa/qzNMuDpAQKQ2snUWa7/+tFZYD4gMCmEAwBh6wfYvLR/1VJOcJoWcGBwMrgYWIc4tsrWyf9VR83MBCS12Fr' +
            'of6JPzI4pk3SN0ld/GhuzGnCY2SgAEADIqDwYCiwRg4hSDAE5CAAj4XaSJf/84jEMkT8FmQQ9ytcde6rTyGEXZ29GrERfEaA' +
            'CQGhQAkCgzGDYdAYhJQgBK2pt4nnkcgs4Lkib0ymHpZQzVO6chZ8tAdayr/r1bVu7Xzxvc1X+htSmUvszEsAgQJE0JdgQDV8' +
            'RuXzsacyar7zltruHKWxbi+cuEQQBS5gSN4dvZVefhd5f7W/ncv1TkpkHh7ElauXrO95fvf45913GlpoinsYCXwCL0M1s79T' +
            'v97nl/2sMO35lsMaXkYiMAsFoFl2Pe/f/pIqLIkAGQmcPo1AkBT7Jf7rQRSLxVIMDaIG0hsCgBHpl9SB9aP1KWXx3CADAffa' +
            'VPfFIYay16ctSOR5SSGo06G4wsOg4YCgOYUCMag+EdcDgYfgiYFAMj4j+BD/84jEMUPsFmQQ7ys+EHSpL1ypnS4RmAqrYCAQ' +
            'I2oSiyRiQOn+8GcECIYNkuVxtpX7jjqOvo9cZxlcWZrS1mgvRPmA2uhB2l7Zs6pu9nN3a9i1SdqRNrCCcwoaD7EfMWARFNYj' +
            '6Rd/IXX3jUpe8+3rc891LSio0MChOYr9x7+svx7r7OXMd47mrxIaBYIx5TnPPLLHDmsc/r3rN2l7SQWoYYHXgKOgyZccvnmZ' +
            '1I00KC8jhLimOADGooAsLCJmjrbVt/OGaQm0DNq9FwmQNijV0f9fWXSkMaBUNAZdQ4gsQ0wWgyS0kqWvdllU9TAn7kDo8uit' +
            'B1mCXJfRyZ8YCfSGYUwV8mHF0TAkADDoMTam6T4oTQ4khoFAoAiOojCSDJz/84jENEXUFmAQ7uvMhiUTU7qOyubhxVckBlAA' +
            '5aOhg2KZuhk5neIJgkACC7LGdxyHLeeT8yl7Y5Ln4lcSdaml0Rihg0eyI9qZ3RX8dcxq91hT8zqRqHWhJcmFIIHXIqjRHFYB' +
            'NPjc1EbVacyv5U385aq23alLuhUCDQti0ttcv5bx3rP63O67WxubjJK7LVwUL/n753943MO1t3dfKY2zQyU0Fyhb8Uu8ufrD' +
            'veZfruHaS1k/qOpLNqKxynqZazZHfpsm8+eEBgNULYOOI8AoAn2S++pN6aRmMYBEQgZrTwXPkAJ80MKzNF1r0upZUGZVRGG7' +
            'oiryjbytzt2bMNROmqxObhUOspXMjKIwEhADyYKauJhmBSiECARgEsTUQEj/84jEL0XsDmQI9ytdAaic2D701d+W7lNp3U9x' +
            'IAJB0AAEmAKDIYYhxRl0kAgDp7OjNV7Uti0ti7eSuIR2MzUcm6eKX2emMWWlRdprH8n45nXrZ0liny7OxVnS5RCBDAyJOkVg' +
            'wkD1NpLbhD3N5Ka1ivl3D/wzsPZPTAhFJkcFO/Yxw/uG8qusbW888L+OGdKSGRLuAVXY9vZ5YW8/wxlGud3ylhpcphdCgJot' +
            'OortLavf27nz/1vLfILYTPOUY0EBMNoRT2ObwZP62dVRmTw8AarOYohsDdZR9f6kK1pqSQIODbgGzh6CwEHGRSy1VnXW9DRT' +
            'OYoYUACwALtYHDbWrliVw9C6K7lQUfLPZfBCmYAAYwdEU0M4E5JGUwsBABD/84jEKkH8Fmi47yr8Fl/0hAqC3Thi3+Na3bpK' +
            '0ytosBhQ1YYukYcA58dkgbojQmTxalIa8z2h9u8/HoU78TgGQzKgrDKWCjHioTHoJTn38dYdywwvX7eHa0y3BBswIbDjknMF' +
            'AZU7kRiNxSD/q9/feZ85aooTk6Q4IwMYAwgpsitkl07qr2qQSJkIlIFhOSomqCdPrZBIzW6J9A6ZCJghXIN5R9GJ40spd03W' +
            'umqTA+C8KYBhEvASAhNoJ1oIf0b1JGI5wGnBoJmRcMCmS1f91oImpeIiFhQGtRKFrRIl9BBZkkmpk2+tArEvbcwYPL7j6RO5' +
            'XmsJ+8ygEABTUweIWX330a+ytL8AgkMBRkQnHCSeYrBbPmbswX42krn4Yhz/84jENUCsFo3g5ifInP5XlcrhteceR4Lpv0Zi' +
            'WZhkCwE7jkRS65EUibX4vEHIhyWX4gzh1G5oS1rqqEILBwLc5hjXJZYpKSu/kswlEYnJXD9Zy5G3BIhuhocDJJx5di64vK4b' +
            'h/KGH8nO7z1Y3bjiwhbMvGX5p60ssYcww5+ubp+yunp6eN32QAyylCm7r3KTDDDDleNxu/UlFjDlJykj45cmWTiBopAuIIIL' +
            'N02TT6jjIgVGKr//rTTTOEwISANqEGHC8bv1031pp9kg/4GJhqpBDoIf9MzJstq1ngliVS5+rne1MrsZlrix8FF1AMUzlrLF' +
            'CQVg1DOFA4AYEvdMOA/UXl9W5TXK1PjNU8slUDQWvoiEpst11Hdxw7QRa5T/84jERTlTxp3jWMAAtnOal3KWplTUsBp32U/I' +
            'VLaKmtSqXdwv03O00qv16Gw2F1xHMwJLwwTDucd7f+lpce17NWU2as7ALQFyvtAr8zWdympscd7vY/V5llcy7qOqVMxqcvcy' +
            'w5urf7ZmZbz7lPf1EobUMSjbLR2LP5Z//93+v1387tfT63e5813n////////MKSlRVXDT9z//3+OXf//3/dYSiELtilQ5X4x' +
            'pOoAEIEYAAQB3kzDHkAQbmZ1y1EzEFjIDXCiSlSAAxq4xsF5kbTCgkMftAXuJi0LGYGCbMWMMzuyYDtebd7QMCjBgLWxDT60' +
            'lPk7YGB5lmJgJulp0GRkgGVlSaUIoFGFK6UqnvMThUVBQCAhh4GAUGmDhGT/84jEclaD3n1zmuABoCMLgACBEcAYcHTC4+rZ' +
            '8x5WBRlhE42jS1ziQCUtSuTlQQlAALNGARlWzwx1vRmQ1CSbRHrQictMiBQJMxm4yaCDBIOVvXou14k/waBOymU3stdx2rXU' +
            'llFR0bRjBAmLTxqVVkRo7lVgyGUyjAYAaU06UxHn/+v/f//35U4BhAeQVhXt0/sFAoSc2Xw/GHTTSViT1izXYKuTzCgsBQwC' +
            'rygz9/+9///r//UxLHUb8xaMQMFMa+FefUCMLjFnb92KKcp2qsmWiz0uKVAIWdcSLzz+tGY0YFBQYCmlPc/r6yB2v/+Vqy3l' +
            'G0WXLvZWra0KoNRFcJQNidGVQmACAcfgiACFLgdDdEJHCyD6EOJc/J6LcGr/84jEKzqLoXgDzHgBhxM43Q1JLXhKhbQ1I4WQ' +
            'fQhxLn5KRbhNhxM5KRNSWvCfDdE1ISyEqE2Jc/J6QYeolzOSkekyYBfi2k5MmIX4nSFQzlOY0jqjp00VDATyGoaraMSHM2WF' +
            'ifRtwXsXEKta/Ft/NrW+a1+KvYuoT6NuCxK5muwq17R8wq1loxK59d6xK5muwq2LqE9Vr3T5XRtwWJXM12FWvaQmFWstGJXP' +
            'rvWJXM13qte0hMKte0fK6NmC+fPtwXsXEJ69rqz60UbVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=',
        glocke: 'SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAbAAAO' +
            'fAAVFRUeHh4eJycnJzAwMDk5OTlCQkJCS0tLVFRUVF1dXV1mZmZmb29veHh4eIGBgYGKioqTk5OTnJycnKWlpa6urq63t7e3' +
            'wMDAwMnJydLS0tLb29vb5eXl7e3t7ff39/f///8AAAAATGF2YzYxLjE5AAAAAAAAIGoAAAAAJAQ8AAAAAAAADnws1ymiAAAA' +
            'AAAAAAAAAAAAAP/zUMQAGPPWDAFFOAHOeQOEOAAcIpz//mN0MMUwxp55+ee+YY0xqn/8wxlMM8xqDg0IKI4DxLKADg7LjhBh' +
            '8mg3Jn////+hhjTG/mN////+p7oe5hiiOD8SygDwdlxwaGKfV/5n////q6GDQgo0GhkdtsbtorFdqFgRBBZDVo1vhpP/81LE' +
            'ER7ECsJfjGgAwT70N4V6vpXybZ6BcUg3TTMz1bdnQNz+v8eCjBlD1WpP/ra3rV6af6Q9R1/PC4l//T9BDstQnmWVvroqIhLs' +
            'yX/9P6nt8dgcw3eqvUyXSHih6H/9upco6kFILdNUfAdBALjPq79lbrOmq3MVKdLJ4JsCkfyTjP/zUsQMHIvesvXMUAG6o+wO' +
            'lZJTOh84+8f9SpzpxMYqEaGERMPCpzD9VPYfmTDArE/VNT6SOZq8yhIxjbe6XBDBSa39a2vp1///douD87Y8xGq8xlt6M5/b' +
            'zP/+oUQ5k1dXuZY84s32ZmZq/QxJ/9X9R4uqlT30jcZCNgdHSwoDfiYH//NQxA8cg+K6XDIUvY4YQE2Uiu+UgVNuqeKtIHHj' +
            'DHhE+MbSCQNp8O6d+yzpcdK8K6LbxKT7YSS3+9ULHpZU///9KisG6XIGI7Oi89l6qyLqRfpp/3QVxMabrebXOliM5qKZUjMo' +
            '3oued/R23Y8W1lUiSbqm6TmHIQ40swct1j4Fsf/zUsQSHfPmqvRiGxApPigsmPGVKlSYvwxQR/a4KKul0KHS6/OJA3/2QzR8' +
            'NqtU0WrC0VP/2dSIzpt/7JJLbVemz//6taIjyEXWmqkSEk6v385+n///oh3Hi1L6aSXSJI0PrrRUjWiatUp1v//U3XEkG5qF' +
            'JUj3xqQwwMj+LVXNLZnk//NSxBAdE+K6/mGOPLFSbmKz0zwzBfPZ14vEyCF5aTlpZ2coM/OayIuZRRweU40uac1HM3QvNCMP' +
            'b9lSYqLR0rVV//9mQFRvW1Bmipucaca+eYY9Ff//+qCkxfzjTlQ9nMZ/XY9N72eimL//QDi4J8Vqe1R51zbaUugVLtyUZBUg' +
            'ga//81DEER5T5rL8eNSxpFjsM71XrPOBWwzgPBILJsgRUYe5s5hYqxcHVq81WOVLJ3LGlzTHJTnNX0daiyG385aKYTGqxyts' +
            '9dfddeyuPChOzOrmO7V7P//3+9vacrDUjY5dFQ10qiKQs9vmutNOfr+7N1OKF2VqiYR3hGQ1U4RBfjaV//NSxAwaG+K/HHjO' +
            '9cq0iPgl6b8CFpri6mtmNeLnEORwnywfMnZWJHRdTeWMP/mHRqVRyKf2GrOM3C7xxo4SBJW+7JU63r///9EGEznKGslaL/M/' +
            '///6lG/qxztSbu/9r+isn//mA/HktWSXGoTBThMEJs5QjJ4xzZHEX8ddFUx0zFz/81DEGRmb4q5SQNVkajZpr1GV+zLJAnrm' +
            'rp//l9UNs6oKMltJkOLllHwTQir/NzprzTOj///ucGZRV3Fxh3/9P0f/0r9WBbJHs//7qb3znNNb0pb/q/qBKKVqRjEYthWF' +
            'BmnHsYINo+kVRCnVLvZAOBx+RnJ0eIkwXu9zOD//u7n1//NSxCcYU+ay6kDU9f9ER3d7dEM/qroEgib+2eee////U/mOQBQj' +
            'UnzDC6v/X6//f/9aoDL6fMMaeefue9P//339X9AoB2Iq3aX3qXgkIQSO1KKMpmjf9Pm+ol4v1e876EQ1wFs1NeAhQsERyF09' +
            'HhH/5d+OT0jTZZKtq+/OCUJn//T/81LEOxfb5r5UeNTx0////gPhSnVaazf/1+pv//9YwGyT//mqdX33fr+9frNO9I4qlZVX' +
            'mopna2GBqAFbaNjtzl8m4vOB1GJCm+9RKUCojEs436uWcPB63L2l6krIeehf5124uOoqIj0PONsZT+GYm/9Fcy3T2///woRM' +
            '+xv///T////zUMRRGcvmxx56VHT4rHM5j9HY9FShO3pz37t0qZ/o/zCzqlVSanlzW1GChgP9vD7baaLOUOmv59kQJoRosQ2o' +
            'eplFZ7q6XZXxw9Es5tUWyNvdFdTlMeb9NQhb+qWQqY5y3bRv//8QjvOUwaoexys6WSyG9zTv///FZdv/9DjUsnv/81LEXhlz' +
            '4sseMw7Esit/r/p+OEbpp6DQjaENQgjZRbOjb2WNxKUET3rl3Tkfex9lLmG+pa6THlH/dGdUMb1VzVNs7/ofQkT///7f//XE' +
            'kKc8xS48Hx7pf/07Kn//9CMkEKGxqN7uk9GIyimH9T5lzFp3MV2X9DWvdBkFivGrtIn6wf/zUMRuGePitnZplDQIh1H1GPBC' +
            'R+TrDMgm4YnMF7zt/Kkh9zctmGPUpTyr2erlkWcyoqHs+uyTS84eHt/W6p/0//9dHBcC2j3UZv//r+n//9YUB9/mmHmoeah5' +
            '5i5qWRUszm2ua57fc0ZEnmgthoTGptpqeTU3hWUrmAVAYV7dwc//81LEexsT6sJWeNQUBD0K7qXy2Q2eWasuum424yTnHobo' +
            'tAFzGD63MLdQ1nlR77J3u5FRXqeilZ1sl+t6QhlPqr/bV2XSb//v0gggQbNzr//6/06f//1JgUxQRnfMUDJdXNnRWp1IrSK3' +
            'rZTpUjrVN/TLPWH0lXp0VnhkTZNg3ouNov/zUsSEHevetxbC2nlRXiKjwX3ja41eRpoNc3mnzFfLtMOB7uuGQH0ctg/uOHLi' +
            '30eaFQ0fzBAJI74omnoiJjnhkTNs+ukbLRGWLS2/7dXZCtv//8KIKaqus///q/apS2oIIN6CnQZAyApwlUz55PWVmp8zQdBA' +
            '6SiC1OidlzLU1pLN//NQxIIkO+K3Hnra9BSqaZw8c/kUo+mHUWwA2GgiNK4FYIGANUGhPR2qkrK6lbIEV9NA1XHkrU8REO4i' +
            'Wnb8nY8zHXtImbnPa8Thn160sydzyiDj1Y3iUYUtNW7yfytaklIikUVerqVMU79tf/1e95iEwLvTWzMYn2//v+c6vb765//z' +
            'UsRmI8PmovR6YL1QFrMXSS86tFI+6kCypkUlJJpGalGCkj71IM58yQOd9AfPrWK4Jmwi+6iFW4dzX1yiSoLgBwgLsOjlGoQY' +
            'Mqgb5DcQgzHefcf7kU9pSVpzpiQTWjvBE/5Hx3iGiYsXCpXSmm6gYu/5/CeABOr5F6////iYNelG//NSxE0ci+LLHkDPbT3/' +
            '01/mGTOZPf/MIgGCggef59Ns8gaehh7prMuZfRf7bfiA4i1VhVV9/7tRLO0K4vCHpLpRH/mnnG2tQy2pp3L8SF8K7RsQ3pXU' +
            'fopynIPzDnU9XFxjUWq19KKYptjjFbv6up4YDz+rmnGn92tZf//9xEBYe7H/81DEUB6z4sb8exQc7k6fZk6TPz/1SlqapMgV' +
            '2NcxPWpxqFXHUP0VNUVFSnRf9GbzxEBZHj2orVZjaf/5YyyhAUFso2U4iZXfdIRWwco1Hts9sD4kRpXe3udiIQM7H0O+3Hbs' +
            '++4ddPT0hNJ5hyubH1I9WS59UmjYLP2moiMWvpbX//NSxEodg+LG/mDVZf//zQHggOeaxUun/9fzP//9g9Z/2NJEOmmlBZn9' +
            'plbGIdoiM9f5zeweCagoiWRHhGdM0GmoBwwNtT5SHT5tTxLuhZZkx14kVxsz3dsByiJA7xL6T8mlHESzQRNXY30OmqptV29W' +
            'mhVJf9a111Zqf//3NCoFKXf/81DEShuT5r8eehR8d0GI7f1f8x/v///mhJPY832MQ5zjjiIlrVc/Ved6f+rfEWFlVUM3mc43' +
            'GySoQia9akJsiKh8IAETFOQiwnbG5UNrYY+qQsiI1VIJD0Zs45e6G5lchnQjj3c5utFZ8TVP//9dL+r/+pEd48H2Zilf+3mX' +
            '61bd//NSxFAaW+Ku/klavWjv6SmMzpOIZomg91f7JK/b///6PzMHkg5qZjea70cckCrAqbjurt/p2mgD8hEzbLt6n4qmvtta' +
            'Z29PrPhh//q/+cyIIwoOpigamaT1VTjA8JG9bdWOnVN9P//7FivqTH3///3raitXVJyqQnBQghFmMu7p1uf/81LEXBorQrr+' +
            'SNS8Hkw9r3qY4jVF/0AEZSWn8aDQh9taGh5fBZgsPZ0KWH/U35WlX/hmZmb/6xII381VzX81/+zMzNf/DWValASAj8Q1/zP6' +
            't///mNMLEKUrFmN///3///NHoThub/OO5ppCKxN+mb5yZxz+d7t0HwNQskrgq6mgo//zUMRpGcPmklJAlcgykbbEDEFupUcx' +
            'yme2X83XpDrlYrIZS26AMBqtYzl8vQ2VpSlzP6PKgtGCX/q3uVnWb//+4CgVPMNFf/3Vvm///oAwgBn/3oZ5io5jU/1L9St/' +
            'VuhwBFBZEDCf/6KipuYpgYIGQ7CTBQQMEHIdyoqKis3/////81LEdxZz5mZeKcugYplRUUjuVFRUVm///1lllI2UMDBA0cYS' +
            'GChgYIOjihIYGCBhAxESqiLkqqhwMSquuSqqmUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zUMSTFDM05AwAh3VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVU=',
    };
    const kanaele = { taster: 'Schalter und Taster', relais: 'Relais', summer: 'Summer', motor: 'Motor', hupe: 'Horn', glocke: 'Glocke' };
    const protokoll = [];
    const ANLAUF = .8;
    const AUSLAUF = 1.4;
    const rast = (t, gain) => [
        { t, dauer: .008, gain, rausch: { typ: 'highpass', hz: 3500 } },
        { t, dauer: .02, gain: gain * .5, hz: 2600, hzEnde: 1800 },
    ];
    const wippeKlang = {
        an: [
            { t: 0, dauer: .012, gain: .5, rausch: { typ: 'bandpass', hz: 2200, q: 1.4 } },
            { t: .016, dauer: .07, gain: .55, hz: 150, hzEnde: 95 },
            { t: .016, dauer: .02, gain: .2, rausch: { typ: 'highpass', hz: 3000 } },
        ],
        aus: [
            { t: 0, dauer: .012, gain: .42, rausch: { typ: 'bandpass', hz: 2600, q: 1.2 } },
            { t: .02, dauer: .06, gain: .42, hz: 120, hzEnde: 80 },
        ],
    };
    const schuetzKlang = {
        an: [
            { t: 0, dauer: .014, gain: .8, rausch: { typ: 'lowpass', hz: 900, q: .8 } },
            { t: 0, dauer: .09, gain: .9, hz: 90, hzEnde: 48 },
            { t: .045, dauer: .07, gain: .22, hz: 130, hzEnde: 95 },
        ],
        aus: [
            { t: 0, dauer: .01, gain: .35, rausch: { typ: 'highpass', hz: 3200 } },
            { t: 0, dauer: .02, gain: .2, hz: 1900, hzEnde: 1500 },
        ],
    };
    function erstellen() {
        let kontext = null;
        const melderQuellen = new Map();
        let master = null;
        let bereit = null;
        let spielt = false;
        const puffer = new Map();
        const ausgaenge = new Map();
        const pegelWerte = new Map();
        function merken(klang, phase) {
            if (!spielt || !kontext)
                return;
            protokoll.push({ klang, phase, zeit: Math.round(kontext.currentTime * 1000) / 1000 });
            if (protokoll.length > 100)
                protokoll.splice(0, protokoll.length - 100);
        }
        function pegel(kanal, wert) {
            if (wert === undefined)
                return pegelWerte.get(kanal) ?? 100;
            const neu = Math.max(0, Math.min(100, Number.isFinite(wert) ? wert : 100));
            pegelWerte.set(kanal, neu);
            const node = ausgaenge.get(kanal);
            if (node && kontext)
                node.gain.setTargetAtTime(neu / 100, kontext.currentTime, .03);
            return neu;
        }
        async function start() {
            if (!kontext) {
                const aktuell = new AudioContext();
                kontext = aktuell;
                master = aktuell.createGain();
                master.gain.value = 0;
                master.connect(aktuell.destination);
                for (const name of Object.keys(kanaele)) {
                    const kanal = aktuell.createGain();
                    kanal.gain.value = pegel(name) / 100;
                    kanal.connect(master);
                    ausgaenge.set(name, kanal);
                }
                bereit = Promise.all(Object.entries(aufnahmen).map(async ([name, daten]) => {
                    const bytes = Uint8Array.from(atob(daten), x => x.charCodeAt(0));
                    puffer.set(name, await aktuell.decodeAudioData(bytes.buffer));
                })).then(() => undefined);
            }
            await Promise.all([kontext.resume(), bereit]);
            if (master)
                master.gain.value = 0.32;
            spielt = true;
        }
        function abspielen(typ, schleife, schneller = 1, kanal = typ, lautheit = 1) {
            const daten = puffer.get(typ);
            const ausgang = ausgaenge.get(kanal);
            if (!kontext || !ausgang || !daten)
                return null;
            const quelle = kontext.createBufferSource();
            const pegel = kontext.createGain();
            quelle.buffer = daten;
            quelle.loop = schleife;
            quelle.playbackRate.value = schneller;
            pegel.gain.value = schleife ? 0.6 : lautheit;
            quelle.connect(pegel).connect(ausgang);
            quelle.onended = () => { quelle.disconnect(); pegel.disconnect(); };
            quelle.start();
            return quelle;
        }
        function motor() {
            const aktuell = kontext;
            const ausgang = ausgaenge.get('motor');
            if (!aktuell || !ausgang)
                return null;
            const t0 = aktuell.currentTime;
            const brummen = aktuell.createGain();
            brummen.gain.setValueAtTime(.02, t0);
            brummen.gain.linearRampToValueAtTime(.12, t0 + ANLAUF);
            brummen.gain.setTargetAtTime(.075, t0 + ANLAUF, .12);
            brummen.connect(ausgang);
            const toene = [49, 100, 151].map((hz, i) => {
                const ton = aktuell.createOscillator();
                const oberton = aktuell.createGain();
                oberton.gain.value = 1 / (i + 1) ** 2;
                ton.frequency.setValueAtTime(hz * .55, t0);
                ton.frequency.linearRampToValueAtTime(hz, t0 + ANLAUF);
                ton.connect(oberton).connect(brummen);
                ton.onended = () => { ton.disconnect(); oberton.disconnect(); };
                ton.start(t0);
                return ton;
            });
            merken('motor', 'anlauf');
            const betrieb = window.setTimeout(() => merken('motor', 'betrieb'), ANLAUF * 1000);
            return (auslaufen = false) => {
                window.clearTimeout(betrieb);
                const jetzt = aktuell.currentTime;
                brummen.gain.cancelScheduledValues(jetzt);
                if (auslaufen) {
                    brummen.gain.setValueAtTime(Math.max(brummen.gain.value, .0001), jetzt);
                    brummen.gain.exponentialRampToValueAtTime(.0001, jetzt + AUSLAUF);
                    for (const ton of toene) {
                        ton.frequency.cancelScheduledValues(jetzt);
                        ton.frequency.setValueAtTime(Math.max(ton.frequency.value, 1), jetzt);
                        ton.frequency.exponentialRampToValueAtTime(18, jetzt + AUSLAUF);
                        ton.stop(jetzt + AUSLAUF + .05);
                    }
                    merken('motor', 'auslauf');
                }
                else {
                    brummen.gain.setTargetAtTime(0, jetzt, .01);
                    for (const ton of toene)
                        ton.stop(jetzt + .08);
                }
                toene.at(-1).addEventListener('ended', () => brummen.disconnect(), { once: true });
            };
        }
        function synthese(kanal, stoesse) {
            const aktuell = kontext;
            const ausgang = ausgaenge.get(kanal);
            if (!aktuell || !ausgang)
                return false;
            const jetzt = aktuell.currentTime;
            for (const s of stoesse) {
                const t0 = jetzt + s.t;
                const verstaerker = aktuell.createGain();
                verstaerker.gain.setValueAtTime(s.gain, t0);
                verstaerker.gain.exponentialRampToValueAtTime(.0001, t0 + s.dauer);
                verstaerker.connect(ausgang);
                let quelle;
                if (s.rausch) {
                    const frames = Math.ceil(aktuell.sampleRate * s.dauer);
                    const puffer = aktuell.createBuffer(1, frames, aktuell.sampleRate);
                    const daten = puffer.getChannelData(0);
                    for (let i = 0; i < frames; i++)
                        daten[i] = Math.random() * 2 - 1;
                    const rauschen = aktuell.createBufferSource();
                    const filter = aktuell.createBiquadFilter();
                    rauschen.buffer = puffer;
                    filter.type = s.rausch.typ;
                    filter.frequency.value = s.rausch.hz;
                    filter.Q.value = s.rausch.q ?? .7;
                    rauschen.connect(filter).connect(verstaerker);
                    quelle = rauschen;
                }
                else {
                    const ton = aktuell.createOscillator();
                    ton.frequency.setValueAtTime(s.hz ?? 440, t0);
                    if (s.hzEnde)
                        ton.frequency.exponentialRampToValueAtTime(s.hzEnde, t0 + s.dauer);
                    ton.connect(verstaerker);
                    quelle = ton;
                }
                quelle.start(t0);
                quelle.stop(t0 + s.dauer + .02);
                quelle.onended = () => verstaerker.disconnect();
            }
            return true;
        }
        function melder(id, typ, an) {
            const beenden = melderQuellen.get(id);
            if (an && !beenden) {
                if (typ === 'motor') {
                    const stoppMotor = motor();
                    if (stoppMotor)
                        melderQuellen.set(id, stoppMotor);
                    return;
                }
                const neu = abspielen(typ === 'glocke' ? typ : 'hupe', typ !== 'glocke', typ === 'summer' ? 1.17 : 1, typ);
                if (neu) {
                    melderQuellen.set(id, () => neu.stop());
                    merken(typ, 'an');
                }
            }
            if (!an && beenden) {
                beenden(typ === 'motor');
                melderQuellen.delete(id);
                if (typ !== 'motor')
                    merken(typ, 'aus');
            }
        }
        function melderStoppen() {
            for (const beenden of melderQuellen.values())
                beenden();
            melderQuellen.clear();
        }
        function impuls(typ, phase, anzahl = 1) {
            let gespielt = false;
            if (typ === 'taster') {
                const los = phase === 'los';
                gespielt = !!abspielen('taster', false, los ? 1.3 : 1, 'taster', los ? .5 : 1);
            }
            else if (typ === 'relais') {
                gespielt = !!abspielen('relais', false, phase === 'an' ? 1 : .85);
            }
            else if (typ === 'schuetz') {
                gespielt = synthese('relais', phase === 'an' ? schuetzKlang.an : schuetzKlang.aus);
            }
            else if (typ === 'wippe') {
                gespielt = synthese('taster', phase === 'an' ? wippeKlang.an : wippeKlang.aus);
            }
            else {
                const rasten = Math.max(1, Math.min(Math.trunc(anzahl), 6));
                const laut = phase === 'an' ? .45 : .36;
                gespielt = synthese('taster', Array.from({ length: rasten }, (_, i) => rast(i * .06, laut)).flat());
            }
            if (gespielt)
                merken(typ, phase);
        }
        function stopp() {
            melderStoppen();
            spielt = false;
            if (master)
                master.gain.value = 0;
        }
        function schliessen() {
            stopp();
            if (kontext)
                void kontext.close().catch(() => undefined);
            kontext = null;
            master = null;
            ausgaenge.clear();
        }
        return { start, melder, melderStoppen, impuls, stopp, schliessen, pegel };
    }
    return { erstellen, kanaele, protokoll };
})();
